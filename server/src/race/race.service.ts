import { isMultiPack } from '../common/utils/packs';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { CreateRaceDto } from './dto/create-race.dto';
import { UpdateRaceDto } from './dto/update-race.dto';
import { PrismaService } from '../prisma/prisma.service';
import { Race } from '@prisma/client';
import { RaceStage, RacerType } from '../common/types/race.types';
import { RaceProgressionService } from './services/race-progression.service';
import { RaceGenerationService } from './services/race-generation.service';
import { CompetitionService } from '../competition/competition.service';
import { errorMessage } from '../common/utils/error';
import {
  describeIncompleteHeats,
  findIncompleteHeats,
  HeatRef,
} from './scoring/incomplete-heats';
import {
  findUnbrokenTies,
  groupRunoffLanes,
  orderFinalStandings,
  RunoffRace,
  runoffHeatPlaces,
} from './scoring/final-standings';
import { FinalStatusResponseDto } from './dto/final-status-response.dto';
import {
  checkHeatResults,
  nextUnscoredHeat,
  SubmittedResult,
} from './scoring/heat-results';

/** Preliminary runs per car, decided for the January 30 derby (#98). */
const DEFAULT_PRELIMINARY_ROUNDS = 3;

@Injectable()
export class RaceService {
  private readonly logger = new Logger(RaceService.name);

  constructor(
    private prisma: PrismaService,
    private progression: RaceProgressionService,
    private generator: RaceGenerationService,
    private competitionService: CompetitionService,
  ) {}

  async createRaceAndHeats(createRaceDto: CreateRaceDto) {
    const { raceType, racerType } = createRaceDto;
    const targetStage = raceType as RaceStage;
    const numLanes = this.competitionService.getNumLanes();

    this.logger.debug(
      `createRaceAndHeats called with raceType: ${raceType} (target stage to create)`,
    );

    // Create the PRELIMINARY race - this is the starting point
    if (targetStage === RaceStage.PRELIMINARY) {
      this.logger.debug('createRaceAndHeats: creating preliminary race');
      if (createRaceDto.laneMode === 'rotation') {
        // All rounds at once (#98). The first round is returned so the caller
        // can open the stage; the rest follow it in the race list.
        const rounds = await this.generator.createPreliminaryRounds(
          racerType as RacerType,
          createRaceDto.rounds ?? DEFAULT_PRELIMINARY_ROUNDS,
        );
        return rounds[0];
      }
      return this.generator.createPreliminaryRace(racerType as RacerType);
    }

    // Once a division has a final, asking for the final again means breaking
    // its ties with a run-off (#87), the same way asking for the next stage
    // again is how a dead heat gets used.
    if (targetStage === RaceStage.FINAL) {
      const existingFinal = await this.prisma.race.findFirst({
        where: { raceType: RaceStage.FINAL, racerType: racerType },
      });
      if (existingFinal) {
        return this.createFinalRunoff(racerType as RacerType);
      }
    }

    // For all other stages, we need to get results from the previous stage
    const previousStage = this.progression.getPreviousStage(targetStage);
    if (!previousStage) {
      throw new Error(`Cannot create ${targetStage}: no previous stage found`);
    }

    // Nobody advances until every heat of the previous stage, and its dead
    // heat if there is one, has a place for every lane. An unscored lane would
    // otherwise total 0, the best possible score (#85).
    const deadheatStage = this.progression.getDeadheatStage(previousStage);
    const incomplete: Array<{ stage: number; heats: HeatRef[] }> = [];
    for (const stage of [previousStage, deadheatStage]) {
      if (!stage) continue;
      const heats = await this.findUnscoredHeats(stage, racerType);
      if (heats.length > 0) incomplete.push({ stage, heats });
    }
    if (incomplete.length > 0) {
      throw new BadRequestException(
        describeIncompleteHeats(targetStage, incomplete),
      );
    }

    // Calculate who advances to the target stage
    const advancingCount = await this.progression.calculateAdvancingCount(
      targetStage,
      numLanes,
      racerType as RacerType,
    );
    this.logger.debug(`advancingCount for ${targetStage}: ${advancingCount}`);

    // Check if a deadheat exists. The check above guarantees that if it does,
    // it is fully scored, so its results can be used.
    let hasDeadheatResults = false;

    if (deadheatStage) {
      const deadheatCheck = await this.prisma.heatLane.findFirst({
        where: {
          raceType: deadheatStage,
          racerType: racerType,
        },
      });
      hasDeadheatResults = deadheatCheck !== null;
    }

    this.logger.debug(`hasDeadheatResults: ${hasDeadheatResults}`);

    if (hasDeadheatResults) {
      // Deadheat exists and has results - use special logic
      if (!deadheatStage) {
        throw new Error(
          `No deadheat stage defined for previous stage ${previousStage}`,
        );
      }

      // Get preliminary results only (without deadheat)
      const prelimResults = await this.getStageResultsOnly(
        previousStage,
        racerType,
      );
      this.logger.debug(
        `prelim-only results: ${JSON.stringify(prelimResults)}`,
      );

      // Determine who definitely advances and who was tied from prelims
      const { advancing: definitelyAdvancing, tiedCarIds } =
        this.progression.determineAdvancingResults(
          prelimResults,
          advancingCount,
        );

      this.logger.debug(
        `definitelyAdvancing from prelims: ${JSON.stringify(definitelyAdvancing)}`,
      );
      this.logger.debug(
        `tiedCarIds from prelims: ${JSON.stringify(tiedCarIds)}`,
      );

      // Get deadheat results for the tied cars
      const deadheatResults = await this.getStageResultsOnly(
        deadheatStage,
        racerType,
      );
      this.logger.debug(`deadheat results: ${JSON.stringify(deadheatResults)}`);

      // Filter to only include cars that were in the tied set
      const tiedCarsDeadheatResults = deadheatResults.filter((r) =>
        tiedCarIds.includes(r.carId),
      );

      // Calculate how many spots remain for the tied cars
      const spotsRemaining = advancingCount - definitelyAdvancing.length;
      this.logger.debug(
        `spotsRemaining for deadheat winners: ${spotsRemaining}`,
      );

      // Sort tied cars by their deadheat results and take top N
      const sortedTiedCars = tiedCarsDeadheatResults.sort(
        (a, b) => a.totalScore - b.totalScore,
      );
      const advancingFromDeadheat = sortedTiedCars
        .slice(0, spotsRemaining)
        .map((r) => r.carId);

      this.logger.debug(
        `advancingFromDeadheat: ${JSON.stringify(advancingFromDeadheat)}`,
      );

      // Combine definitely advancing with deadheat winners
      const allAdvancing = [...definitelyAdvancing, ...advancingFromDeadheat];
      this.logger.debug(
        `total advancing to ${targetStage}: ${JSON.stringify(allAdvancing)}`,
      );

      // Create target stage race
      return this.generator.createNextStageRace(
        allAdvancing,
        targetStage,
        racerType as RacerType,
      );
    } else {
      // No deadheat results yet - use normal logic
      const results = await this.getStageResultsOnly(previousStage, racerType);
      this.logger.debug(
        `results from previous stage (${previousStage}): ${JSON.stringify(results)}`,
      );

      const { advancing, needsTiebreaker, tiedCarIds } =
        this.progression.determineAdvancingResults(results, advancingCount);

      this.logger.debug(`needsTiebreaker: ${needsTiebreaker}`);
      this.logger.debug(`tiedCarIds: ${JSON.stringify(tiedCarIds)}`);
      this.logger.debug(
        `these cars are advancing: ${JSON.stringify(advancing)}`,
      );

      // Either handle tie breakers if needed by creating deadheat, or create the target stage's race with all the advancers
      if (needsTiebreaker) {
        if (!deadheatStage) {
          throw new Error(
            `No deadheat stage defined for previous stage ${previousStage}`,
          );
        }
        return this.generator.createDeadheatRace(
          tiedCarIds,
          deadheatStage,
          racerType as RacerType,
        );
      } else {
        // Create target stage race
        return this.generator.createNextStageRace(
          advancing,
          targetStage,
          racerType as RacerType,
        );
      }
    }
  }

  /**
   * Creates a run-off for every group of cars still tied for a place in the
   * final. The final and any earlier run-offs must be fully scored first.
   */
  private async createFinalRunoff(racerType: RacerType): Promise<Race> {
    const incomplete: Array<{ stage: number; heats: HeatRef[] }> = [];
    for (const stage of [RaceStage.FINAL, RaceStage.FINAL_DEADHEAT]) {
      const heats = await this.findUnscoredHeats(stage, racerType);
      if (heats.length > 0) incomplete.push({ stage, heats });
    }
    if (incomplete.length > 0) {
      throw new BadRequestException(
        describeIncompleteHeats(RaceStage.FINAL_DEADHEAT, incomplete),
      );
    }

    const finalResults = await this.getStageResultsOnly(
      RaceStage.FINAL,
      racerType,
    );
    const runoffs = await this.getRunoffRaces(racerType);
    const ties = findUnbrokenTies(finalResults, runoffs);
    this.logger.debug(
      `unbroken ties in ${racerType} final: ${JSON.stringify(ties)}`,
    );

    if (ties.length === 0) {
      throw new BadRequestException(
        `The ${racerType} final already exists and has no ties, so no run-off is needed. Every car has a place.`,
      );
    }
    return this.generator.createFinalRunoffRace(ties, racerType);
  }

  /** Whether the organizer has published this division's final (#97). */
  async isFinalPublished(racerType: string): Promise<boolean> {
    const row = await this.prisma.competitionConfig.findUnique({
      where: { id: 1 },
      select: { publishedResults: true },
    });
    return (row?.publishedResults ?? []).includes(
      `${racerType}:${RaceStage.FINAL}`,
    );
  }

  /**
   * Where a division's final stands, so the app can tell an organizer when a
   * run-off is needed and which places each run-off heat decides (#87).
   */
  async getFinalStatus(racerType: string): Promise<FinalStatusResponseDto> {
    const final = await this.prisma.race.findFirst({
      where: { raceType: RaceStage.FINAL, racerType: racerType },
    });
    if (!final) return { nextStep: 'no-final', ties: [], runoffHeats: [] };

    const finalResults = await this.getStageResultsOnly(
      RaceStage.FINAL,
      racerType,
    );
    const runoffs = await this.getRunoffRaces(racerType);
    const runoffLanes = await this.prisma.heatLane.findMany({
      where: { raceType: RaceStage.FINAL_DEADHEAT, racerType: racerType },
      select: { raceId: true, heatId: true, carId: true },
    });
    const runoffHeats = runoffHeatPlaces(finalResults, runoffs, runoffLanes);

    if ((await this.findUnscoredHeats(RaceStage.FINAL, racerType)).length) {
      // Unscored lanes count as 0, so ties mean nothing yet.
      return { nextStep: 'score-final', ties: [], runoffHeats };
    }

    const tiedGroups = orderFinalStandings(finalResults, runoffs).filter(
      (s) => s.carIds.length > 1,
    );
    const cars = await this.prisma.car.findMany({
      where: { id: { in: tiedGroups.flatMap((g) => g.carIds) } },
      select: {
        id: true,
        carNumber: true,
        name: true,
        racer: { select: { name: true } },
      },
    });
    const carById = new Map(cars.map((c) => [c.id, c]));
    const ties = tiedGroups.map(({ place, carIds }) => ({
      fromPlace: place,
      toPlace: place + carIds.length - 1,
      cars: carIds.map((carId) => ({
        carId,
        carNumber: carById.get(carId)?.carNumber ?? carId,
        carName: carById.get(carId)?.name ?? `Car ${carId}`,
        racerName: carById.get(carId)?.racer?.name ?? null,
      })),
    }));

    const runoffUnscored = (
      await this.findUnscoredHeats(RaceStage.FINAL_DEADHEAT, racerType)
    ).length;
    const nextStep = runoffUnscored
      ? 'score-runoff'
      : ties.length
        ? 'create-runoff'
        : 'done';
    return { nextStep, ties, runoffHeats };
  }

  /** Totals per car for each final run-off race in a division. */
  async getRunoffRaces(racerType: string): Promise<RunoffRace[]> {
    const lanes = await this.prisma.heatLane.findMany({
      where: {
        raceType: RaceStage.FINAL_DEADHEAT,
        racerType: racerType,
        result: { not: null },
      },
      select: { raceId: true, carId: true, result: true },
    });
    return groupRunoffLanes(lanes);
  }

  /** Heats in a stage with a lane that has no result yet. */
  async findUnscoredHeats(
    stage: RaceStage,
    racerType: string,
  ): Promise<HeatRef[]> {
    const lanes = await this.prisma.heatLane.findMany({
      where: {
        raceType: stage,
        racerType: racerType,
        result: null,
      },
      select: { raceId: true, heatId: true, result: true },
    });
    return findIncompleteHeats(lanes);
  }

  async findAll() {
    return this.prisma.race.findMany({
      orderBy: [
        {
          id: 'asc',
        },
      ],
    });
  }

  async findOne(id: number): Promise<Race | null> {
    const oneValue = await this.prisma.race.findUnique({
      where: {
        id: id,
      },
    });

    if (oneValue === null) {
      return null;
    }

    return oneValue;
  }

  async findHeatsForRace(raceId: number) {
    const multiPack = await isMultiPack(this.prisma);
    return await this.prisma.heatLane.findMany({
      where: {
        raceId: raceId,
      },
      include: {
        car: {
          select: {
            id: true,
            carNumber: true,
            name: true,
            racerId: true,
            racer: {
              select: {
                name: true,
                pack: multiPack,
              },
            },
          },
        },
      },
      orderBy: [{ heatId: 'asc' }, { lane: 'asc' }],
    });
  }

  async findHeatLanesByHeatAndRace(heatId: number, raceId: number) {
    const multiPack = await isMultiPack(this.prisma);
    return await this.prisma.heatLane.findMany({
      where: {
        heatId: heatId,
        raceId: raceId,
      },
      include: {
        car: {
          select: {
            id: true,
            carNumber: true,
            name: true,
            racerId: true,
            racer: {
              select: {
                name: true,
                pack: multiPack,
              },
            },
          },
        },
      },
      orderBy: [{ lane: 'asc' }],
    });
  }

  /**
   * Saves the places for every car in one heat together (#88). Either every
   * lane is updated or, if the input is invalid or the database write fails,
   * none are. Returns null if the heat doesn't exist.
   */
  async saveHeatResults(
    raceId: number,
    heatId: number,
    results: SubmittedResult[],
  ) {
    const lanes = await this.prisma.heatLane.findMany({
      where: { raceId, heatId },
      select: { id: true },
    });
    if (lanes.length === 0) return null;

    const problem = checkHeatResults(
      lanes.map((l) => l.id),
      results,
    );
    if (problem) throw new BadRequestException(problem);

    await this.prisma.$transaction(
      results.map(({ laneId, result }) =>
        this.prisma.heatLane.update({
          where: { id: laneId },
          data: { result },
        }),
      ),
    );
    return this.findHeatLanesByHeatAndRace(heatId, raceId);
  }

  /**
   * The next heat to score after this one, in the same stage and division
   * (#88). Returns undefined if the race doesn't exist, null if every other
   * heat is scored.
   */
  async findNextUnscoredHeat(
    raceId: number,
    heatId: number,
  ): Promise<HeatRef | null | undefined> {
    const race = await this.findOne(raceId);
    if (!race) return undefined;
    const unscored = await this.findUnscoredHeats(
      race.raceType as RaceStage,
      race.racerType,
    );
    return nextUnscoredHeat(unscored, { raceId, heatId });
  }

  /**
   * Races in the same division created after this one from its results: the
   * next stage, or a dead heat or run-off for its ties. Changing this race's
   * places doesn't change who is in them, so the app warns the scorer (#88).
   * Returns null if the race doesn't exist.
   */
  async findRacesBuiltFrom(raceId: number): Promise<Race[] | null> {
    const race = await this.findOne(raceId);
    if (!race) return null;
    const stages = this.progression.getStagesBuiltFrom(
      race.raceType as RaceStage,
    );
    if (stages.length === 0) return [];
    return this.prisma.race.findMany({
      where: {
        id: { gt: race.id },
        racerType: race.racerType,
        raceType: { in: stages },
      },
      orderBy: [{ id: 'asc' }],
    });
  }

  async findRoundByRaceType(raceType: number) {
    return await this.prisma.race.findMany({
      where: {
        raceType: raceType,
      },
      orderBy: [{ id: 'asc' }],
    });
  }

  async findRoundByRaceTypeAndRacerType(raceType: number, racerType: string) {
    return await this.prisma.race.findMany({
      where: {
        raceType: raceType,
        racerType: racerType.toLowerCase(),
      },
      orderBy: [{ id: 'asc' }],
    });
  }

  async getStageResults(
    stage: RaceStage,
    racerType: string,
  ): Promise<Array<{ carId: number; totalScore: number }>> {
    // Get heat results for the main stage
    const mainStageResults = await this.prisma.heatLane.findMany({
      where: {
        raceType: stage,
        racerType: racerType,
      },
      select: {
        carId: true,
        result: true,
        raceId: true,
        raceType: true,
      },
      orderBy: [{ raceId: 'asc' }, { lane: 'asc' }],
    });

    // Group main stage results by car and calculate total score
    const mainResultMap = new Map<number, number>();

    for (const heat of mainStageResults) {
      if (heat.carId !== null) {
        const currentTotal = mainResultMap.get(heat.carId) ?? 0;
        const resultValue = heat.result ?? 0;
        mainResultMap.set(heat.carId, currentTotal + resultValue);
      }
    }

    // Check if there's a deadheat stage and if it has results
    const deadheatStage = this.progression.getDeadheatStage(stage);

    if (deadheatStage) {
      const deadheatResults = await this.prisma.heatLane.findMany({
        where: {
          raceType: deadheatStage,
          racerType: racerType,
        },
        select: {
          carId: true,
          result: true,
        },
      });

      // If deadheat results exist, use those scores for cars that participated
      if (deadheatResults.length > 0) {
        const deadheatResultMap = new Map<number, number>();

        for (const heat of deadheatResults) {
          if (heat.carId !== null) {
            const currentTotal = deadheatResultMap.get(heat.carId) ?? 0;
            const resultValue = heat.result ?? 0;
            deadheatResultMap.set(heat.carId, currentTotal + resultValue);
          }
        }

        // Replace main stage scores with deadheat scores for cars that participated in deadheat
        for (const [carId, score] of deadheatResultMap.entries()) {
          mainResultMap.set(carId, score);
        }
      }
    }

    // Convert to array of results
    return Array.from(mainResultMap.entries()).map(([carId, totalScore]) => ({
      carId,
      totalScore,
    }));
  }

  async getStageResultsOnly(
    stage: RaceStage,
    racerType: string,
  ): Promise<Array<{ carId: number; totalScore: number }>> {
    // Get heat results for only the specified stage (no deadheat merging)
    const stageResults = await this.prisma.heatLane.findMany({
      where: {
        raceType: stage,
        racerType: racerType,
      },
      select: {
        carId: true,
        result: true,
      },
    });

    // Group results by car and calculate total score
    const resultMap = new Map<number, number>();

    for (const heat of stageResults) {
      if (heat.carId !== null) {
        const currentTotal = resultMap.get(heat.carId) ?? 0;
        const resultValue = heat.result ?? 0;
        resultMap.set(heat.carId, currentTotal + resultValue);
      }
    }

    // Convert to array of results
    return Array.from(resultMap.entries()).map(([carId, totalScore]) => ({
      carId,
      totalScore,
    }));
  }

  async update(id: number, updateRaceDto: UpdateRaceDto): Promise<Race | null> {
    const checkIndex = await this.prisma.race.findUnique({
      where: {
        id: id,
      },
    });

    if (checkIndex === null) {
      return null;
    }

    return await this.prisma.race.update({
      where: {
        id: id,
      },
      data: updateRaceDto,
    });
  }

  async remove(id: number): Promise<Race | null> {
    const checkIndex = await this.prisma.race.findUnique({
      where: {
        id: id,
      },
    });

    if (checkIndex === null) {
      return null;
    }

    // A later stage, dead heat or run-off was built from this race's places,
    // so deleting it would leave them without their source (#94). Delete the
    // later races first.
    const later = (await this.findRacesBuiltFrom(id)) ?? [];
    if (later.length > 0) {
      const names = later.map((r) => `race ${r.id} (${r.raceName})`).join(', ');
      throw new ConflictException(
        `Race ${id} can't be deleted because ${names} was created from it. Delete that first.`,
      );
    }

    // Heat lanes reference the race, so remove them in the same transaction:
    // a failure can't leave a race with half its heats.
    const [, deleted] = await this.prisma.$transaction([
      this.prisma.heatLane.deleteMany({ where: { raceId: id } }),
      this.prisma.race.delete({ where: { id } }),
    ]);
    return deleted;
  }

  /** Rebuilds the unscored preliminary rounds, for a late entry (#98). */
  regeneratePreliminaryRounds(racerType: RacerType): Promise<Race[]> {
    return this.generator.regeneratePreliminaryRounds(racerType);
  }

  async clearRaceTable(): Promise<string> {
    // Delete HeatLane records first due to foreign key constraint
    await this.prisma
      .$queryRaw`DELETE FROM public."HeatLane" WHERE "raceId" IS NOT NULL`;
    await this.prisma.$queryRaw`DELETE FROM public."Race"`;
    await this.prisma
      .$queryRaw`ALTER SEQUENCE public."Race_id_seq" RESTART WITH 1`;
    await this.prisma
      .$queryRaw`ALTER SEQUENCE public."HeatLane_id_seq" RESTART WITH 1`;
    return 'Race table and related HeatLane records cleared, sequences restarted';
  }

  async importRacesFromCSV(
    fileBuffer: Buffer,
  ): Promise<{ success: number; failed: number; errors: string[] }> {
    const results = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    };

    try {
      // Convert buffer to string and normalize line endings
      const content = fileBuffer.toString('utf-8').replace(/\r\n/g, '\n');

      // Split into lines and remove empty lines
      const lines = content
        .split('\n')
        .filter((line) => line.trim().length > 0);

      if (lines.length === 0) {
        throw new BadRequestException('CSV file is empty');
      }

      // Validate header
      const header = lines[0].toLowerCase().trim();

      if (header !== 'racename,numlanes,racetype,racertype') {
        throw new BadRequestException(
          `Invalid CSV header. Expected: 'racename,numlanes,racetype,racertype', Got: '${header}'`,
        );
      }

      // Process each line
      for (const line of lines.slice(1)) {
        try {
          const fields = line.split(',').map((field) => field.trim());

          if (fields.length !== 4) {
            throw new Error(
              `Expected 4 fields, but got ${fields.length} fields`,
            );
          }

          const [raceName, numLanesStr, raceTypeStr, racerType] = fields;

          // Validate required name
          if (!raceName) {
            throw new Error('Race name is required');
          }

          // Convert and validate numeric fields
          const numLanes = parseInt(numLanesStr);
          if (isNaN(numLanes) || numLanes <= 0) {
            throw new Error(`Invalid number of lanes: ${numLanesStr}`);
          }

          const raceType = parseInt(raceTypeStr);
          if (isNaN(raceType)) {
            throw new Error(`Invalid race type: ${raceTypeStr}`);
          }

          // Validate race type is a valid RaceStage
          if (!Object.values(RaceStage).includes(raceType)) {
            throw new Error(
              `Invalid race type: ${raceType}. Must be a valid RaceStage value`,
            );
          }

          // Validate racer type
          const validRacerTypes = ['cub', 'sibling', 'adult'];
          const normalizedRacerType = racerType.toLowerCase();
          if (!validRacerTypes.includes(normalizedRacerType)) {
            throw new Error(
              `Invalid racerType: ${racerType}. Must be one of: ${validRacerTypes.join(', ')}`,
            );
          }

          // Create race
          await this.prisma.race.create({
            data: {
              raceName,
              numLanes,
              raceType,
              racerType: normalizedRacerType,
            },
          });

          results.success++;
        } catch (error) {
          this.logger.warn(
            `Error processing line: ${line}: ${errorMessage(error)}`,
          );
          results.failed++;
          results.errors.push(
            `Failed to import race from line: ${line}. Error: ${errorMessage(error)}`,
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Fatal error during import: ${errorMessage(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new BadRequestException(
        `CSV import failed: ${errorMessage(error)}`,
      );
    }

    this.logger.log(
      `Import completed: ${results.success} succeeded, ${results.failed} failed`,
    );
    return results;
  }
}
