import { Car } from '@prisma/client';
import {
  RaceGenerationService,
  buildBalancedHeats,
} from './race-generation.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RaceProgressionService } from './race-progression.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage, RacerType } from '../../common/types/race.types';

/** Cars per heat, in heat order. */
function sizes(heats: string[][]): number[] {
  return heats.map((heat) => heat.length);
}

function cars(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `car${i + 1}`);
}

describe('buildBalancedHeats', () => {
  it('splits 6 finalists on 5 usable lanes into 3 + 3, not 5 + 1', () => {
    expect(sizes(buildBalancedHeats(cars(6), 5))).toEqual([3, 3]);
  });

  it('splits 12 semifinalists on 5 usable lanes into 4 + 4 + 4', () => {
    expect(sizes(buildBalancedHeats(cars(12), 5))).toEqual([4, 4, 4]);
  });

  it('keeps full heats unchanged when all 4 of 4 lanes are usable', () => {
    expect(buildBalancedHeats(cars(4), 4)).toEqual([
      ['car1', 'car2', 'car3', 'car4'],
    ]);
    expect(sizes(buildBalancedHeats(cars(8), 4))).toEqual([4, 4]);
  });

  it('keeps heat sizes within one car of each other', () => {
    // 11 cars on 4 lanes: 3 heats, sizes 4, 4, 3.
    expect(sizes(buildBalancedHeats(cars(11), 4))).toEqual([4, 4, 3]);
    // 7 cars on 6 lanes: 2 heats, sizes 4, 3.
    expect(sizes(buildBalancedHeats(cars(7), 6))).toEqual([4, 3]);
  });

  it('places every car exactly once', () => {
    const input = cars(13);
    const placed = buildBalancedHeats(input, 5).flat();
    expect(placed.sort()).toEqual([...input].sort());
  });

  it('returns no heats for no cars', () => {
    expect(buildBalancedHeats([], 5)).toEqual([]);
  });
});

describe('RaceGenerationService.createRace', () => {
  type HeatLaneData = { heatId: number; lane: number; carId: number };

  function setup(usableLanes: number[]) {
    const heatLanes: HeatLaneData[] = [];

    // Writes are only available on the transaction client, so any write that
    // bypasses the transaction fails the test.
    const tx = {
      race: { create: jest.fn().mockResolvedValue({ id: 1 }) },
      heatLane: {
        createMany: jest.fn(({ data }: { data: HeatLaneData[] }) => {
          heatLanes.push(...data);
          return Promise.resolve({ count: data.length });
        }),
      },
    };
    const prisma = {
      car: {
        findMany: jest.fn(({ where }: { where: { id: { in: number[] } } }) =>
          Promise.resolve(where.id.in.map((id) => ({ id }) as Car)),
        ),
      },
      $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
        fn(tx),
      ),
    };
    const progression = {
      getConfiguration: jest.fn(() => ({ stageName: 'final' })),
    };
    const competition = {
      getUsableLanes: () => [...usableLanes],
      getUsableLaneCount: () => usableLanes.length,
    };

    const service = new RaceGenerationService(
      prisma as unknown as PrismaService,
      progression as unknown as RaceProgressionService,
      competition as unknown as CompetitionService,
    );
    return { service, heatLanes, prisma, tx };
  }

  function realCars(n: number): Car[] {
    return Array.from({ length: n }, (_, i) => ({ id: i + 1 }) as Car);
  }

  /** Lane numbers used by each heat, sorted. */
  function lanesByHeat(heatLanes: HeatLaneData[]): number[][] {
    const heatIds = [...new Set(heatLanes.map((hl) => hl.heatId))].sort(
      (x, y) => x - y,
    );
    return heatIds.map((heatId) =>
      heatLanes
        .filter((hl) => hl.heatId === heatId)
        .map((hl) => hl.lane)
        .sort((x, y) => x - y),
    );
  }

  it('races 6 finalists as 3 + 3 on a 6-lane track with lane 4 disabled', async () => {
    const { service, heatLanes } = setup([1, 2, 3, 5, 6]);

    await service.createRace(RaceStage.FINAL, realCars(6), RacerType.CUB);

    // No placeholder rows (#86): one lane row per car, two lanes empty per heat.
    expect(heatLanes).toHaveLength(6);
    const heats = lanesByHeat(heatLanes);
    expect(heats).toHaveLength(2);
    for (const lanes of heats) {
      expect(lanes).toHaveLength(3);
      expect(new Set(lanes).size).toBe(3);
      for (const lane of lanes) expect([1, 2, 3, 5, 6]).toContain(lane);
    }
    expect(heatLanes.map((hl) => hl.carId).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('races 4 cars in one full heat on a 4-lane track', async () => {
    const { service, heatLanes } = setup([1, 2, 3, 4]);

    await service.createRace(RaceStage.FINAL, realCars(4), RacerType.CUB);

    expect(lanesByHeat(heatLanes)).toEqual([[1, 2, 3, 4]]);
    expect(heatLanes.map((hl) => hl.carId).sort()).toEqual([1, 2, 3, 4]);
  });

  it('generates a 90-car preliminary round in one transaction and one lane insert', async () => {
    // 90 cars on 4 lanes: 23 heats (21 of 4 and 2 of 3), 90 lane rows.
    const { service, heatLanes, prisma, tx } = setup([1, 2, 3, 4]);

    await service.createRace(
      RaceStage.PRELIMINARY,
      realCars(90),
      RacerType.CUB,
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.heatLane.createMany).toHaveBeenCalledTimes(1);
    expect(heatLanes).toHaveLength(90);
    const counts = lanesByHeat(heatLanes).map((lanes) => lanes.length);
    expect(counts).toHaveLength(23);
    expect(counts.filter((n) => n === 3)).toHaveLength(2);
  });

  it('fails the whole generation when the lane insert fails', async () => {
    const { service, prisma, tx } = setup([1, 2, 3, 5, 6]);
    tx.heatLane.createMany.mockRejectedValueOnce(new Error('insert failed'));

    // The error must escape the transaction callback so Prisma rolls back the
    // race written before it (checked against a real database in the smoke
    // test).
    await expect(
      service.createRace(RaceStage.FINAL, realCars(6), RacerType.CUB),
    ).rejects.toThrow('insert failed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.race.create).toHaveBeenCalledTimes(1);
  });

  it('puts each group of tied finalists in its own run-off heat', async () => {
    const { service, heatLanes, tx } = setup([1, 2, 3, 4, 5, 6]);

    // Cars 1 and 2 tied for 1st; cars 5, 6 and 7 tied for 5th.
    await service.createFinalRunoffRace(
      [
        [1, 2],
        [5, 6, 7],
      ],
      RacerType.CUB,
    );

    expect(tx.race.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        raceType: RaceStage.FINAL_DEADHEAT,
      }) as unknown,
    });
    const carsByHeat = [0, 1].map((heatId) =>
      heatLanes
        .filter((hl) => hl.heatId === heatId)
        .map((hl) => hl.carId)
        .sort(),
    );
    expect(carsByHeat).toEqual([
      [1, 2],
      [5, 6, 7],
    ]);
    expect(heatLanes).toHaveLength(5);
  });
});
