import {
  Injectable,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage, RacerType } from '../../common/types/race.types';
import { Race, Prisma } from '@prisma/client';
import { CarRecord } from '../../car/car-record';
import {
  scheduleLaneRotation,
  ScheduledRound,
} from '../scheduling/lane-rotation';
import { RaceProgressionService } from './race-progression.service';
import { buildBalancedHeats } from '../scheduling/balanced-heats';

export { buildBalancedHeats };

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

  /** Every car eligible for the division's preliminary rounds. */
  private findPreliminaryCars(racerType: RacerType) {
    return this.prisma.car.findMany({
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
  }

  async createPreliminaryRace(racerType: RacerType): Promise<Race> {
    const cars = await this.findPreliminaryCars(racerType);
    return this.createRace(RaceStage.PRELIMINARY, cars, racerType);
  }

  /**
   * Creates every preliminary round at once with lane rotation (#98): each car
   * runs a different lane in every round while rounds <= lanes. All rounds are
   * written in one transaction, so the print sheet covers the whole stage and a
   * failure leaves no half-built stage. Returns the rounds in order.
   */
  async createPreliminaryRounds(
    racerType: RacerType,
    rounds: number,
  ): Promise<Race[]> {
    // Rotation plans every round together, so a second batch on top of an
    // existing one would be scheduled blind to it. Late entries use
    // regeneratePreliminaryRounds instead.
    const existing = await this.prisma.race.count({
      where: { raceType: RaceStage.PRELIMINARY, racerType },
    });
    if (existing > 0) {
      throw new ConflictException(
        `This division already has ${existing} preliminary race(s). Delete them first to start again, or regenerate the unscored rounds to add a late entry.`,
      );
    }
    const cars = await this.findPreliminaryCars(racerType);
    const schedule = scheduleLaneRotation({
      cars: cars.map((c) => c.id),
      lanes: this.competitionService.getUsableLanes(),
      rounds,
    });
    return this.prisma.$transaction(async (tx) => {
      const races: Race[] = [];
      for (const round of schedule) {
        races.push(
          await this.writeRound(tx, RaceStage.PRELIMINARY, round, racerType),
        );
      }
      return races;
    });
  }

  /**
   * Rebuilds the preliminary rounds that haven't been scored (#98), for a late
   * entry. Scored rounds stay as they are and count as history, so no car is
   * given a lane it has already run. Refused once a later stage exists, since
   * its field was picked from the old rounds.
   */
  async regeneratePreliminaryRounds(racerType: RacerType): Promise<Race[]> {
    const existing = await this.prisma.race.findMany({
      where: { raceType: RaceStage.PRELIMINARY, racerType },
      include: { lane: true },
      orderBy: { id: 'asc' },
    });
    const unscored = existing.filter((r) =>
      r.lane.every((hl) => hl.result === null),
    );
    if (unscored.length === 0) {
      throw new BadRequestException(
        'There are no unscored preliminary rounds to regenerate.',
      );
    }
    const later = await this.prisma.race.findFirst({
      where: { racerType, raceType: { not: RaceStage.PRELIMINARY } },
    });
    if (later) {
      throw new ConflictException(
        `Can't regenerate preliminary rounds because race ${later.id} (${later.raceName}) was created after them. Delete it first.`,
      );
    }

    const scored = existing.filter((r) => !unscored.includes(r));
    const history: ScheduledRound<number>[] = scored.map((race) => {
      const heatIds = [...new Set(race.lane.map((hl) => hl.heatId))].sort(
        (a, b) => a - b,
      );
      return heatIds.map((heatId) =>
        race.lane
          .filter((hl) => hl.heatId === heatId)
          .map((hl) => ({ car: hl.carId, lane: hl.lane })),
      );
    });

    const cars = await this.findPreliminaryCars(racerType);
    const schedule = scheduleLaneRotation({
      cars: cars.map((c) => c.id),
      lanes: this.competitionService.getUsableLanes(),
      rounds: unscored.length,
      history,
    });
    const oldIds = unscored.map((r) => r.id);
    return this.prisma.$transaction(async (tx) => {
      await tx.heatLane.deleteMany({ where: { raceId: { in: oldIds } } });
      await tx.race.deleteMany({ where: { id: { in: oldIds } } });
      const races: Race[] = [];
      for (const round of schedule) {
        races.push(
          await this.writeRound(tx, RaceStage.PRELIMINARY, round, racerType),
        );
      }
      return races;
    });
  }

  /** Writes one race whose heats and lanes are already decided. */
  private async writeRound(
    tx: Prisma.TransactionClient,
    stage: RaceStage,
    round: ScheduledRound<number>,
    racerType: RacerType,
  ): Promise<Race> {
    const lanesPerHeat = this.competitionService.getUsableLaneCount();
    const config = this.progression.getConfiguration(stage, lanesPerHeat);
    const race = await tx.race.create({
      data: {
        raceName: config.stageName,
        numLanes: lanesPerHeat,
        raceType: stage,
        racerType,
      },
    });
    await tx.heatLane.createMany({
      data: round.flatMap((heat, heatId) =>
        heat.map(({ car, lane }) => ({
          result: null,
          lane,
          carId: car,
          heatId,
          raceId: race.id,
          raceType: stage,
          racerType,
        })),
      ),
    });
    return race;
  }

  /**
   * Creates the race and every heat lane in one transaction, so a failure
   * part-way leaves nothing behind for advancement to pick up.
   *
   * Only lanes with a car get a row; an empty lane is the absence of a row.
   */
  async createRace(
    stage: RaceStage,
    cars: CarRecord[],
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
    heats: CarRecord[][],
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
          .filter((c): c is CarRecord => c !== undefined),
        lanesPerHeat,
      ),
    );
    return this.createRaceWithHeats(RaceStage.FINAL_DEADHEAT, heats, racerType);
  }
}
