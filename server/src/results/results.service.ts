import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { RankResultsResponseDto } from './dto/rank-results-response.dto';
import { UnifiedResultsResponseDto } from './dto/unified-results-response.dto';
import { HiddenRound, publishedKey } from '../publication/publication.logic';
import { RaceStage } from '../common/types/race.types';
import { findBestOfTheRest } from './best-of-the-rest.query';
import { CarDetailsDto } from './dto/car-details.dto';
import { TeamStandingsResponseDto } from './dto/team-standings-response.dto';
import { isMultiPack } from '../common/utils/packs';
import { computeTeamStandings } from '../race/scoring/den-standings';
import {
  groupRunoffLanes,
  orderFinalStandings,
} from '../race/scoring/final-standings';

// Used to calculate weighted score: PLACE_WEIGHT_MULTIPLIER * original lane result
const PLACE_WEIGHT_MULTIPLIER = 100;

@Injectable()
export class ResultsService {
  private readonly logger = new Logger(ResultsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get unified results with flexible filtering based on the include parameter
   * Supports filtering by racerType, raceType, rank, or combinations
   *
   * @param include - Comma-separated filter values (e.g., "cub", "10", "lion,20")
   * @param exclude - Comma-separated raceType values to exclude (e.g., "30")
   * @param hidden - Rounds not yet published; their heats are left out of every total (#97)
   * @returns Array of weighted total results
   */
  async getUnifiedResults(
    include: string,
    exclude?: string,
    hidden: HiddenRound[] = [],
  ): Promise<UnifiedResultsResponseDto[]> {
    if (!include || include.trim() === '') {
      throw new BadRequestException('include parameter is required');
    }

    const parts = include.split(',').map((p) => p.trim());

    // Parse the include parameter to determine filter type
    const filters: {
      racerType?: string;
      raceType?: number;
      rank?: string;
    } = {};

    // Valid racerTypes and ranks
    const racerTypes = ['cub', 'sibling', 'adult'];
    const ranks = ['lion', 'tiger', 'wolf', 'bear', 'webelos', 'aol'];

    for (const part of parts) {
      const asNumber = parseInt(part);

      // Check if it's a raceType (number: 10, 20, 30, 40, 50, 60)
      if (!isNaN(asNumber) && [10, 20, 30, 40, 50, 60].includes(asNumber)) {
        filters.raceType = asNumber;
      }
      // Check if it's a racerType
      else if (racerTypes.includes(part.toLowerCase())) {
        filters.racerType = part.toLowerCase();
      }
      // Check if it's a rank
      else if (ranks.includes(part.toLowerCase())) {
        filters.rank = part.toLowerCase();
      } else {
        throw new BadRequestException(
          `Invalid filter value: "${part}". Must be a racerType (cub/sibling/adult), raceType (10/20/30/40/50/60), or rank (lion/tiger/wolf/bear/webelos/aol)`,
        );
      }
    }

    // Build the where clause based on filters. A single stage also needs its
    // unscored lanes, to tell which heats and cars are still to run (#89).
    const stage = filters.raceType;
    const whereClause: Prisma.HeatLaneWhereInput = stage
      ? {}
      : {
          result: {
            not: 0, // Only include records with actual results
          },
        };

    // Add racerType filter if specified
    if (filters.racerType) {
      whereClause.racerType = filters.racerType;
    }

    // Add raceType filter if specified
    if (filters.raceType) {
      whereClause.raceType = filters.raceType;
    }

    // Handle exclude parameter for raceTypes
    if (exclude && exclude.trim() !== '') {
      const excludeParts = exclude.split(',').map((p) => p.trim());
      const excludeRaceTypes: number[] = [];

      for (const part of excludeParts) {
        const asNumber = parseInt(part);
        if (!isNaN(asNumber) && [10, 20, 30, 40, 50, 60].includes(asNumber)) {
          excludeRaceTypes.push(asNumber);
        } else {
          throw new BadRequestException(
            `Invalid exclude value: "${part}". Must be a raceType (10/20/30/40/50/60)`,
          );
        }
      }

      if (excludeRaceTypes.length > 0) {
        // If a specific raceType is included, we can't also exclude it
        if (filters.raceType && excludeRaceTypes.includes(filters.raceType)) {
          throw new BadRequestException(
            'Cannot include and exclude the same raceType',
          );
        }
        whereClause.raceType = {
          notIn: excludeRaceTypes,
        };
      }
    }

    // Add rank filter if specified (requires joining through car->racer)
    if (filters.rank) {
      whereClause.car = {
        racer: {
          rank: filters.rank,
        },
      };
    }

    // Leave out rounds the organizer hasn't published, so no total reveals them.
    if (hidden.length > 0) {
      whereClause.NOT = hidden.map((h) => ({
        racerType: h.racerType,
        raceType: { in: h.raceTypes },
      }));
    }

    // Query heat lanes with the constructed filters
    const heatLanes = await this.prisma.heatLane.findMany({
      select: {
        carId: true,
        result: true,
        racerType: true,
        raceType: true,
        raceId: true,
        heatId: true,
        car: {
          select: {
            racer: {
              select: {
                rank: true,
              },
            },
          },
        },
      },
      where: whereClause,
    });

    // Group results by carId and calculate weighted totals
    const carResults = new Map<
      number,
      {
        rank?: string | null;
        racerType: string;
        raceType?: number | null;
        weightedTotal: number;
        heatsRun: number;
        heatsScheduled: number;
      }
    >();
    // Whether every lane of each heat has its place.
    const heats = new Map<string, boolean>();

    heatLanes.forEach((lane) => {
      // null is not run yet; 0 is what older data used for the same (#85).
      const run = !!lane.result;
      // Totals across stages only count places.
      if (!lane.carId || (!stage && lane.result === null)) return;

      const heat = `${lane.raceId}:${lane.heatId}`;
      heats.set(heat, (heats.get(heat) ?? true) && run);

      let car = carResults.get(lane.carId);
      if (car) {
        // Without a raceType filter the total spans race types.
        if (!stage) car.raceType = null;
      } else {
        car = {
          rank: lane.car?.racer?.rank || null,
          racerType: lane.racerType,
          raceType: stage || null,
          weightedTotal: 0,
          heatsRun: 0,
          heatsScheduled: 0,
        };
        carResults.set(lane.carId, car);
      }
      car.heatsScheduled += 1;
      if (run) {
        car.heatsRun += 1;
        car.weightedTotal += lane.result! * PLACE_WEIGHT_MULTIPLIER;
      }
    });

    const stageHeatsTotal = heats.size;
    const stageHeatsRun = [...heats.values()].filter(Boolean).length;
    // A stage nobody has raced yet has no standings.
    if (stage && ![...carResults.values()].some((c) => c.heatsRun > 0)) {
      return [];
    }

    // Convert to response DTOs, lowest weightedTotal first (lower is better).
    // In a single stage, cars with heats still to run go after the rest, so
    // fewer heats can't put them ahead (#89).
    const results: UnifiedResultsResponseDto[] = Array.from(
      carResults.entries(),
    )
      .map(([carId, data]) => ({
        carId,
        rank: data.rank,
        racerType: data.racerType,
        raceType: data.raceType,
        weightedTotal: data.weightedTotal,
        ...(stage && {
          heatsRun: data.heatsRun,
          heatsScheduled: data.heatsScheduled,
          stageHeatsRun,
          stageHeatsTotal,
        }),
      }))
      .sort((a, b) => {
        if (!stage) return a.weightedTotal - b.weightedTotal;
        const [aDone, bDone] = [a, b].map(
          (r) => r.heatsRun === r.heatsScheduled,
        );
        if (aDone !== bDone) return aDone ? -1 : 1;
        // Among unfinished cars, the ones further along come first.
        const heatsDiff = aDone ? 0 : b.heatsRun! - a.heatsRun!;
        return heatsDiff || a.weightedTotal - b.weightedTotal;
      });

    if (filters.raceType === Number(RaceStage.FINAL)) {
      // Only cars that have run all their heats get a place.
      const done = (r: UnifiedResultsResponseDto) =>
        r.heatsRun === r.heatsScheduled;
      return this.withCarDetails([
        ...(await this.applyFinalRunoffs(results.filter(done), whereClause)),
        ...results.filter((r) => !done(r)),
      ]);
    }
    return this.withCarDetails(results);
  }

  /** Adds each result's car and racer, with one query for all of them (#89). */
  private async withCarDetails<T extends { carId: number }>(
    results: T[],
  ): Promise<(T & CarDetailsDto)[]> {
    if (results.length === 0) return [];
    const multiPack = await isMultiPack(this.prisma);
    const cars = await this.prisma.car.findMany({
      select: {
        id: true,
        carNumber: true,
        name: true,
        racerId: true,
        racer: {
          select: { name: true, den: !multiPack, pack: multiPack, rank: true },
        },
      },
      where: { id: { in: results.map((r) => r.carId) } },
    });
    const byId = new Map(cars.map((c) => [c.id, c]));
    return results.map((result) => {
      const car = byId.get(result.carId);
      return car
        ? {
            ...result,
            carNumber: car.carNumber,
            carName: car.name,
            racerId: car.racerId,
            racerName: car.racer.name,
            den: car.racer.den,
            pack: car.racer.pack,
            racerRank: car.racer.rank,
          }
        : result;
    });
  }

  /**
   * Orders final results using the final run-offs to break ties (#87) and
   * gives each car its place. Cars still tied share a place.
   */
  private async applyFinalRunoffs(
    results: UnifiedResultsResponseDto[],
    finalWhere: Prisma.HeatLaneWhereInput,
  ): Promise<UnifiedResultsResponseDto[]> {
    // Same division and rank filters as the final, but the run-off stage.
    const runoffLanes = await this.prisma.heatLane.findMany({
      select: { raceId: true, carId: true, result: true },
      where: {
        ...finalWhere,
        raceType: RaceStage.FINAL_DEADHEAT,
        result: { not: null },
      },
    });

    const standings = orderFinalStandings(
      results.map((r) => ({ carId: r.carId, totalScore: r.weightedTotal })),
      groupRunoffLanes(runoffLanes),
    );
    const byCar = new Map(results.map((r) => [r.carId, r]));
    return standings.flatMap(({ place, carIds }) =>
      carIds.map((carId) => ({ ...byCar.get(carId)!, place })),
    );
  }

  /**
   * Cub den and rank standings (#108). Unpublished semifinals and finals are
   * left out for everyone, so every screen shows the same standings.
   */
  async getTeamStandings(
    published: readonly string[],
  ): Promise<TeamStandingsResponseDto> {
    const include = {
      semifinal: published.includes(publishedKey('cub', RaceStage.SEMIFINAL)),
      final: published.includes(publishedKey('cub', RaceStage.FINAL)),
    };
    const heatLanes = await this.prisma.heatLane.findMany({
      select: {
        carId: true,
        raceId: true,
        raceType: true,
        result: true,
        car: { select: { racer: { select: { den: true, rank: true } } } },
      },
      where: { racerType: 'cub', result: { gt: 0 } },
    });
    const lanes = heatLanes.map(({ car, result, ...lane }) => ({
      ...lane,
      result: result!,
      den: car.racer.den,
      rank: car.racer.rank,
    }));
    const cars = await this.prisma.car.findMany({
      select: { id: true, racer: { select: { den: true, rank: true } } },
      where: { racer: { racerType: 'cub' } },
    });
    const roster = cars.map(({ id, racer }) => ({ carId: id, ...racer }));
    const standings = computeTeamStandings(lanes, include, roster);
    return {
      ...standings,
      // Den numbers repeat across packs, so they say nothing here (#103).
      dens: (await isMultiPack(this.prisma)) ? [] : standings.dens,
      semifinalIncluded: include.semifinal,
      finalIncluded: include.final,
    };
  }

  async getBestOfTheRest(rank: string): Promise<RankResultsResponseDto[]> {
    this.logger.debug(`getBestOfTheRest called with rank: ${rank}`);
    return this.withCarDetails(await findBestOfTheRest(this.prisma, rank));
  }
}
