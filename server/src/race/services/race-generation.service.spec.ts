import { Car } from '@prisma/client';
import {
  RaceGenerationService,
  buildBalancedHeats,
} from './race-generation.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RaceProgressionService } from './race-progression.service';
import { CompetitionService } from '../../competition/competition.service';
import { RaceStage, RacerType } from '../../common/types/race.types';

const BLANK = 'blank';

/** Real cars per heat, in heat order. */
function realCounts(heats: string[][]): number[] {
  return heats.map((heat) => heat.filter((c) => c !== BLANK).length);
}

function cars(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `car${i + 1}`);
}

function blanks(n: number): string[] {
  return Array.from({ length: n }, () => BLANK);
}

describe('buildBalancedHeats', () => {
  it('splits 6 finalists on 5 usable lanes into 3 + 3, not 5 + 1', () => {
    const heats = buildBalancedHeats(cars(6), blanks(4), 5);
    expect(realCounts(heats)).toEqual([3, 3]);
    expect(heats.every((heat) => heat.length === 5)).toBe(true);
  });

  it('splits 12 semifinalists on 5 usable lanes into 4 + 4 + 4', () => {
    const heats = buildBalancedHeats(cars(12), blanks(3), 5);
    expect(realCounts(heats)).toEqual([4, 4, 4]);
    expect(heats.every((heat) => heat.length === 5)).toBe(true);
  });

  it('keeps full heats unchanged when all 4 of 4 lanes are usable', () => {
    expect(buildBalancedHeats(cars(4), [], 4)).toEqual([
      ['car1', 'car2', 'car3', 'car4'],
    ]);
    expect(realCounts(buildBalancedHeats(cars(8), [], 4))).toEqual([4, 4]);
  });

  it('keeps heat sizes within one car of each other', () => {
    // 11 cars on 4 lanes: 3 heats, sizes 4, 4, 3.
    expect(realCounts(buildBalancedHeats(cars(11), blanks(1), 4))).toEqual([
      4, 4, 3,
    ]);
    // 7 cars on 6 lanes: 2 heats, sizes 4, 3.
    expect(realCounts(buildBalancedHeats(cars(7), blanks(5), 6))).toEqual([
      4, 3,
    ]);
  });

  it('places every car exactly once', () => {
    const input = cars(13);
    const heats = buildBalancedHeats(input, blanks(2), 5);
    const placed = heats.flat().filter((c) => c !== BLANK);
    expect(placed.sort()).toEqual([...input].sort());
  });

  it('returns no heats for no cars', () => {
    expect(buildBalancedHeats([], [], 5)).toEqual([]);
  });

  it('rejects the wrong number of blanks', () => {
    expect(() => buildBalancedHeats(cars(6), blanks(3), 5)).toThrow(
      'Expected 4 blanks for 6 cars on 5 lanes, got 3',
    );
  });
});

describe('RaceGenerationService.createRace', () => {
  type HeatLaneData = { heatId: number; lane: number; carId: number };

  function setup(usableLanes: number[]) {
    const heatLanes: HeatLaneData[] = [];
    const blankIds = new Set<number>();
    let nextId = 1000;

    // Writes are only available on the transaction client, so any write that
    // bypasses the transaction fails the test.
    const tx = {
      race: { create: jest.fn().mockResolvedValue({ id: 1 }) },
      racer: { create: jest.fn(() => Promise.resolve({ id: nextId++ })) },
      car: {
        create: jest.fn(() => {
          const id = nextId++;
          blankIds.add(id);
          return Promise.resolve({ id, name: BLANK });
        }),
      },
      heatLane: {
        createMany: jest.fn(({ data }: { data: HeatLaneData[] }) => {
          heatLanes.push(...data);
          return Promise.resolve({ count: data.length });
        }),
      },
    };
    const prisma = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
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
    return { service, heatLanes, blankIds, prisma, tx };
  }

  function realCars(n: number): Car[] {
    return Array.from({ length: n }, (_, i) => ({ id: i + 1 }) as Car);
  }

  it('races 6 finalists as 3 + 3 on a 6-lane track with lane 4 disabled', async () => {
    const { service, heatLanes, blankIds } = setup([1, 2, 3, 5, 6]);

    await service.createRace(RaceStage.FINAL, realCars(6), RacerType.CUB);

    const heatIds = [...new Set(heatLanes.map((hl) => hl.heatId))];
    expect(heatIds).toEqual([0, 1]);
    for (const heatId of heatIds) {
      const heat = heatLanes.filter((hl) => hl.heatId === heatId);
      expect(heat.map((hl) => hl.lane).sort()).toEqual([1, 2, 3, 5, 6]);
      expect(heat.filter((hl) => !blankIds.has(hl.carId))).toHaveLength(3);
    }
    // Same number of blanks as before: 2 heats x 5 lanes - 6 cars.
    expect(blankIds.size).toBe(4);
  });

  it('races 4 cars in one full heat with no blanks on a 4-lane track', async () => {
    const { service, heatLanes, blankIds } = setup([1, 2, 3, 4]);

    await service.createRace(RaceStage.FINAL, realCars(4), RacerType.CUB);

    expect(blankIds.size).toBe(0);
    expect(heatLanes).toHaveLength(4);
    expect(heatLanes.every((hl) => hl.heatId === 0)).toBe(true);
    expect(heatLanes.map((hl) => hl.carId).sort()).toEqual([1, 2, 3, 4]);
  });

  it('generates a 90-car preliminary round in one transaction and one lane insert', async () => {
    // 90 cars on 4 lanes: 23 heats, 2 blanks, 92 lanes.
    const { service, heatLanes, blankIds, prisma, tx } = setup([1, 2, 3, 4]);

    await service.createRace(
      RaceStage.PRELIMINARY,
      realCars(90),
      RacerType.CUB,
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.heatLane.createMany).toHaveBeenCalledTimes(1);
    expect(heatLanes).toHaveLength(92);
    expect(blankIds.size).toBe(2);
    expect(new Set(heatLanes.map((hl) => hl.heatId)).size).toBe(23);
  });

  it('fails the whole generation when the lane insert fails', async () => {
    const { service, prisma, tx } = setup([1, 2, 3, 5, 6]);
    tx.heatLane.createMany.mockRejectedValueOnce(new Error('insert failed'));

    // The error must escape the transaction callback so Prisma rolls back the
    // race and blank cars written before it (checked against a real database
    // in the smoke test).
    await expect(
      service.createRace(RaceStage.FINAL, realCars(6), RacerType.CUB),
    ).rejects.toThrow('insert failed');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.race.create).toHaveBeenCalledTimes(1);
  });
});
