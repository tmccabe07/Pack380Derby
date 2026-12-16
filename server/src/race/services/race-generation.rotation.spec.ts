import { BadRequestException, ConflictException } from '@nestjs/common';
import { Car } from '@prisma/client';
import { RaceGenerationService } from './race-generation.service';
import { PrismaService } from '../../prisma/prisma.service';
import { RaceProgressionService } from './race-progression.service';
import { CompetitionService } from '../../competition/competition.service';
import { RacerType } from '../../common/types/race.types';

type Row = {
  lane: number;
  carId: number;
  heatId: number;
  raceId: number;
  result: number | null;
};

function setup(
  carCount: number,
  existing: { id: number; raceName: string; lane: Row[] }[] = [],
  later: { id: number; raceName: string } | null = null,
) {
  const rows: Row[] = [];
  let nextId = 100;
  const tx = {
    race: {
      create: jest.fn(() => Promise.resolve({ id: nextId++ })),
      deleteMany: jest.fn(() => Promise.resolve({ count: 0 })),
    },
    heatLane: {
      createMany: jest.fn(({ data }: { data: Row[] }) => {
        rows.push(...data);
        return Promise.resolve({ count: data.length });
      }),
      deleteMany: jest.fn(() => Promise.resolve({ count: 0 })),
    },
  };
  const prisma = {
    car: {
      findMany: jest.fn(() =>
        Promise.resolve(
          Array.from({ length: carCount }, (_, i) => ({ id: i + 1 }) as Car),
        ),
      ),
    },
    race: {
      count: jest.fn(() => Promise.resolve(existing.length)),
      findMany: jest.fn(() => Promise.resolve(existing)),
      findFirst: jest.fn(() => Promise.resolve(later)),
    },
    $transaction: jest.fn((fn: (client: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  const lanes = [1, 2, 3, 4, 5, 6];
  const service = new RaceGenerationService(
    prisma as unknown as PrismaService,
    {
      getConfiguration: () => ({ stageName: 'prelim' }),
    } as unknown as RaceProgressionService,
    {
      getUsableLanes: () => [...lanes],
      getUsableLaneCount: () => lanes.length,
    } as unknown as CompetitionService,
  );
  return { service, rows, tx, prisma };
}

describe('RaceGenerationService lane rotation (#98)', () => {
  it('creates every round in one transaction with no repeated lane', async () => {
    const { service, rows, prisma, tx } = setup(60);

    const races = await service.createPreliminaryRounds(RacerType.CUB, 3);

    expect(races).toHaveLength(3);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.race.create).toHaveBeenCalledTimes(3);
    expect(rows).toHaveLength(180);
    const lanesByCar = new Map<number, Set<number>>();
    for (const r of rows) {
      const set = lanesByCar.get(r.carId) ?? new Set<number>();
      set.add(r.lane);
      lanesByCar.set(r.carId, set);
    }
    expect(lanesByCar.size).toBe(60);
    for (const set of lanesByCar.values()) expect(set.size).toBe(3);
  });

  it('refuses to stack rotation rounds on existing preliminary races', async () => {
    const row: Row = { lane: 1, carId: 1, heatId: 0, raceId: 1, result: null };
    const { service, tx } = setup(4, [{ id: 1, raceName: 'p', lane: [row] }]);
    await expect(
      service.createPreliminaryRounds(RacerType.CUB, 3),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.race.create).not.toHaveBeenCalled();
  });

  it('regenerates only unscored rounds and keeps scored lanes as history', async () => {
    // Round 1 (race 1) is scored: cars 1-4 on lanes 1-4. Round 2 is not.
    const scored: Row[] = [1, 2, 3, 4].map((c) => ({
      lane: c,
      carId: c,
      heatId: 0,
      raceId: 1,
      result: c,
    }));
    const unscored: Row[] = [1, 2, 3, 4].map((c) => ({
      lane: 5 - c,
      carId: c,
      heatId: 0,
      raceId: 2,
      result: null,
    }));
    const { service, rows, tx } = setup(5, [
      { id: 1, raceName: 'prelim', lane: scored },
      { id: 2, raceName: 'prelim', lane: unscored },
    ]);

    const races = await service.regeneratePreliminaryRounds(RacerType.CUB);

    expect(races).toHaveLength(1);
    expect(tx.race.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [2] } },
    });
    expect(tx.heatLane.deleteMany).toHaveBeenCalledWith({
      where: { raceId: { in: [2] } },
    });
    // The late entry (car 5) is in the new round, and nobody repeats round 1.
    expect(rows.map((r) => r.carId).sort()).toEqual([1, 2, 3, 4, 5]);
    for (const r of rows) {
      if (r.carId <= 4) expect(r.lane).not.toBe(r.carId);
    }
  });

  it('refuses when every round has been scored', async () => {
    const row: Row = { lane: 1, carId: 1, heatId: 0, raceId: 1, result: 1 };
    const { service } = setup(4, [{ id: 1, raceName: 'p', lane: [row] }]);
    await expect(
      service.regeneratePreliminaryRounds(RacerType.CUB),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses once a later stage exists', async () => {
    const row: Row = { lane: 1, carId: 1, heatId: 0, raceId: 1, result: null };
    const { service, tx } = setup(4, [{ id: 1, raceName: 'p', lane: [row] }], {
      id: 9,
      raceName: 'semifinal',
    });
    await expect(
      service.regeneratePreliminaryRounds(RacerType.CUB),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.race.deleteMany).not.toHaveBeenCalled();
  });
});
