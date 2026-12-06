import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage, RacerType } from '../../common/types/race.types';
import { Race, Car, HeatLane } from '@prisma/client';
import { RaceProgressionService } from './race-progression.service';

/**
 * Splits cars into the fewest heats that fit them, with real cars spread as
 * evenly as possible (heat sizes differ by at most one), then tops each heat up
 * to lanesPerHeat with blanks.
 *
 * Advancement is based on the total lane count while heats use only the usable
 * lanes (see decision 0002), so a round can have a few more cars than fit in
 * whole heats. For example, 6 finalists on 5 usable lanes become 3 + 3 rather
 * than 5 + 1, so no car races alone against blanks.
 *
 * Expects exactly heats x lanesPerHeat - cars.length blanks. Order within each
 * heat is cars first, then blanks; the caller shuffles for lane assignment.
 * Exported for unit testing.
 */
export function buildBalancedHeats<T>(
  cars: T[],
  blanks: T[],
  lanesPerHeat: number,
): T[][] {
  const numHeats = Math.ceil(cars.length / lanesPerHeat);
  if (blanks.length !== numHeats * lanesPerHeat - cars.length) {
    throw new Error(
      `Expected ${numHeats * lanesPerHeat - cars.length} blanks for ${cars.length} cars on ${lanesPerHeat} lanes, got ${blanks.length}`,
    );
  }

  const baseSize = Math.floor(cars.length / numHeats);
  const largerHeats = cars.length % numHeats;
  const heats: T[][] = [];
  let carIndex = 0;
  let blankIndex = 0;

  for (let h = 0; h < numHeats; h++) {
    const realCount = baseSize + (h < largerHeats ? 1 : 0);
    const heat = cars.slice(carIndex, carIndex + realCount);
    carIndex += realCount;
    while (heat.length < lanesPerHeat) {
      heat.push(blanks[blankIndex++]);
    }
    heats.push(heat);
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

  private async createBlankCar(racerType: string): Promise<Car> {
    // Create a blank racer first since racerId is required
    const blankRacer = await this.prisma.racer.create({
      data: {
        name: 'blank',
        den: 'N/A',
        rank: 'N/A',
        racerType: racerType,
      },
    });

    return this.prisma.car.create({
      data: {
        name: 'blank',
        weight: '0',
        racerId: blankRacer.id,
        year: 9999,
        image: 'blank',
      },
    });
  }

  // Ensure Postgres ID sequences are in sync with table max(id)
  // Prevents "Unique constraint failed on the fields: (id)" when sequences drift
  private async ensureIdSequencesInSync(): Promise<void> {
    try {
      await this.prisma.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"Racer"', 'id'), COALESCE((SELECT MAX(id) FROM "Racer"), 0))`,
      );
      await this.prisma.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"Car"', 'id'), COALESCE((SELECT MAX(id) FROM "Car"), 0))`,
      );
    } catch {
      // Best-effort safeguard; ignore errors to avoid blocking race creation
    }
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
        name: { not: 'blank' },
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

  async createRace(
    stage: RaceStage,
    cars: Car[],
    racerType: RacerType,
  ): Promise<Race> {
    // Repair any sequence drift before we start creating rows
    await this.ensureIdSequencesInSync();

    const usableLanes = this.competitionService.getUsableLanes();
    // Use usable lane count instead of the passed parameter
    const effectiveLanesPerHeat = this.competitionService.getUsableLaneCount();

    const config = this.progression.getConfiguration(
      stage,
      effectiveLanesPerHeat,
    );

    // Create the race record
    const race = await this.prisma.race.create({
      data: {
        raceName: config.stageName,
        numLanes: effectiveLanesPerHeat,
        raceType: stage,
        racerType: racerType,
      },
    });

    // Every heat fills all usable lanes, so add blanks for the empty spots.
    const numHeats = Math.ceil(cars.length / effectiveLanesPerHeat);
    const blanks: Car[] = [];
    for (let i = 0; i < numHeats * effectiveLanesPerHeat - cars.length; i++) {
      blanks.push(await this.createBlankCar(racerType));
    }

    // Shuffle who races together, spread real cars evenly across heats, then
    // shuffle within each heat so lanes (and blank positions) are random.
    const heats = buildBalancedHeats(
      this.shuffleCars(cars),
      blanks,
      effectiveLanesPerHeat,
    ).map((heat) => this.shuffleCars(heat));
    const heatLanes: HeatLane[] = [];

    for (let heatIndex = 0; heatIndex < heats.length; heatIndex++) {
      const heatCars = heats[heatIndex];

      for (let laneIndex = 0; laneIndex < heatCars.length; laneIndex++) {
        // Use the actual usable lane number instead of sequential numbering
        const actualLaneNumber = usableLanes[laneIndex] || laneIndex + 1;

        const heatLane = await this.prisma.heatLane.create({
          data: {
            result: 0,
            lane: actualLaneNumber,
            carId: heatCars[laneIndex].id,
            heatId: heatIndex,
            raceId: race.id,
            raceType: stage,
            racerType: racerType,
          },
        });
        heatLanes.push(heatLane);
      }
    }

    return race;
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
}
