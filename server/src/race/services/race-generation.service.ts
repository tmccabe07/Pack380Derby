import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage, RacerType } from '../../common/types/race.types';
import { Race, Car } from '@prisma/client';
import { RaceProgressionService } from './race-progression.service';

/**
 * Splits cars into the fewest heats that fit them, with cars spread as evenly
 * as possible (heat sizes differ by at most one). A heat with fewer cars than
 * lanes simply leaves some lanes empty; there are no placeholder cars (#86).
 *
 * Advancement is based on the total lane count while heats use only the usable
 * lanes (see decision 0002), so a round can have a few more cars than fit in
 * whole heats. For example, 6 finalists on 5 usable lanes become 3 + 3 rather
 * than 5 + 1, so no car races alone.
 *
 * Exported for unit testing.
 */
export function buildBalancedHeats<T>(cars: T[], lanesPerHeat: number): T[][] {
  const numHeats = Math.ceil(cars.length / lanesPerHeat);
  const baseSize = Math.floor(cars.length / numHeats);
  const largerHeats = cars.length % numHeats;
  const heats: T[][] = [];
  let carIndex = 0;

  for (let h = 0; h < numHeats; h++) {
    const size = baseSize + (h < largerHeats ? 1 : 0);
    heats.push(cars.slice(carIndex, carIndex + size));
    carIndex += size;
  }

  return heats;
}

@Injectable()
export class RaceGenerationService {
  constructor(
    private prisma: PrismaService,
    private progression: RaceProgressionService,
    private competitionService: CompetitionService,
  ) {}

  private shuffleCars<T>(cars: T[]): T[] {
    const shuffled = [...cars];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  async createPreliminaryRace(racerType: RacerType): Promise<Race> {
    // Get all eligible cars for the given racer type
    const cars = await this.prisma.car.findMany({
      where: {
        racer: {
          racerType:
            racerType === RacerType.CUB
              ? { notIn: [RacerType.SIBLING, RacerType.ADULT] }
              : { equals: racerType },
        },
      },
      include: {
        racer: true,
      },
      orderBy: {
        id: 'asc',
      },
    });

    return this.createRace(RaceStage.PRELIMINARY, cars, racerType);
  }

  /**
   * Creates the race and every heat lane in one transaction, so a failure
   * part-way leaves nothing behind for advancement to pick up.
   *
   * Only lanes with a car get a row; an empty lane is the absence of a row.
   */
  async createRace(
    stage: RaceStage,
    cars: Car[],
    racerType: RacerType,
  ): Promise<Race> {
    // Shuffle who races together and spread cars evenly across heats.
    const heats = buildBalancedHeats(
      this.shuffleCars(cars),
      this.competitionService.getUsableLaneCount(),
    );
    return this.createRaceWithHeats(stage, heats, racerType);
  }

  /**
   * Creates a race whose heats are already decided, putting each heat's cars
   * on a random choice of the usable lanes, so which lanes stay empty is
   * random too.
   */
  private async createRaceWithHeats(
    stage: RaceStage,
    heats: Car[][],
    racerType: RacerType,
  ): Promise<Race> {
    const usableLanes = this.competitionService.getUsableLanes();
    // Use usable lane count instead of the passed parameter
    const effectiveLanesPerHeat = this.competitionService.getUsableLaneCount();

    const config = this.progression.getConfiguration(
      stage,
      effectiveLanesPerHeat,
    );

    return this.prisma.$transaction(async (tx) => {
      // Create the race record
      const race = await tx.race.create({
        data: {
          raceName: config.stageName,
          numLanes: effectiveLanesPerHeat,
          raceType: stage,
          racerType: racerType,
        },
      });

      const heatLanes = heats.flatMap((heatCars, heatIndex) => {
        const lanes = this.shuffleCars(usableLanes);
        return heatCars.map((car, i) => ({
          // null = not scored yet (#85)
          result: null,
          lane: lanes[i],
          carId: car.id,
          heatId: heatIndex,
          raceId: race.id,
          raceType: stage,
          racerType: racerType,
        }));
      });
      await tx.heatLane.createMany({ data: heatLanes });

      return race;
    });
  }

  async createDeadheatRace(
    tiedCarIds: number[],
    stage: RaceStage,
    racerType: RacerType,
  ): Promise<Race> {
    const cars = await this.prisma.car.findMany({
      where: {
        id: {
          in: tiedCarIds,
        },
      },
      include: {
        racer: true,
      },
    });

    // For deadheats, we enforce full lanes but keep groups together
    return this.createRace(stage, cars, racerType);
  }

  async createNextStageRace(
    advancingCarIds: number[],
    stage: RaceStage,
    racerType: RacerType,
  ): Promise<Race> {
    const cars = await this.prisma.car.findMany({
      where: {
        id: {
          in: advancingCarIds,
        },
      },
    });

    return this.createRace(stage, cars, racerType);
  }

  /**
   * Creates one final run-off race covering every group of cars still tied
   * for a place in the final (#87). Each group gets its own heat, so cars
   * only race the cars they're tied with. A group bigger than the usable
   * lanes is split into balanced heats and compared on its total across them.
   */
  async createFinalRunoffRace(
    tieGroups: number[][],
    racerType: RacerType,
  ): Promise<Race> {
    const cars = await this.prisma.car.findMany({
      where: { id: { in: tieGroups.flat() } },
    });
    const byId = new Map(cars.map((c) => [c.id, c]));
    const lanesPerHeat = this.competitionService.getUsableLaneCount();

    const heats = tieGroups.flatMap((group) =>
      buildBalancedHeats(
        this.shuffleCars(group)
          .map((id) => byId.get(id))
          .filter((c): c is Car => c !== undefined),
        lanesPerHeat,
      ),
    );
    return this.createRaceWithHeats(RaceStage.FINAL_DEADHEAT, heats, racerType);
  }
}
