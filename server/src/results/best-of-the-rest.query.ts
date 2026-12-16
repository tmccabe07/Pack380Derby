import { PrismaService } from '../prisma/prisma.service';
import { RankResultsResponseDto } from './dto/rank-results-response.dto';
import { pickBestOfTheRest } from '../race/scoring/best-of-the-rest';

/**
 * The best-of-the-rest cars for a rank: cars not in the final, furthest stage
 * first, then lowest total. Cars still tied are all returned.
 */
export async function findBestOfTheRest(
  prisma: PrismaService,
  rank: string,
): Promise<RankResultsResponseDto[]> {
  // Get all car IDs that are in the finals race (raceType 30) for racers with the specified rank
  const finalCarIds = await prisma.heatLane.findMany({
    select: {
      carId: true,
    },
    where: {
      raceType: 30, // Finals race type
      car: {
        racer: {
          rank: rank,
        },
      },
    },
    distinct: ['carId'],
  });

  const finalsCarIdSet = new Set(
    finalCarIds.map((lane) => lane.carId).filter((id) => id !== null),
  );

  // Get all heat lanes for cars whose racers have the specified rank, excluding finals cars
  const heatLanes = await prisma.heatLane.findMany({
    select: {
      carId: true,
      result: true,
      raceType: true,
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
    where: {
      result: {
        not: 0,
      },
      carId: {
        notIn: Array.from(finalsCarIdSet),
      },
      car: {
        racer: {
          rank: rank,
        },
      },
    },
  });

  // Furthest stage first, then lowest total at that stage; dead heats only
  // break ties within a stage (see pickBestOfTheRest, #116).
  const best = pickBestOfTheRest(
    heatLanes.flatMap((lane) =>
      lane.carId !== null && lane.result !== null && lane.raceType !== null
        ? [
            {
              carId: lane.carId,
              raceType: lane.raceType,
              result: lane.result,
            },
          ]
        : [],
    ),
  );

  return best.map((r) => ({ ...r, rank }));
}
