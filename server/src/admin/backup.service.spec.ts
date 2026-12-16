import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BackupService } from './backup.service';

const backupJson = () => ({
  version: 1,
  exportedAt: '2027-01-30T00:00:00.000Z',
  tables: {
    racer: [{ id: 1, name: 'A', racerType: 'cub' }],
    car: [{ id: 1, name: 'Car', weight: '5', racerId: 1 }],
    race: [{ id: 1, raceName: 'R' }],
    voteCategory: [],
    heatlane: [{ id: 1, lane: 1, carId: 1, raceId: 1, heatId: 0 }],
    vote: [],
    competitionConfig: [
      {
        id: 1,
        numLanes: 4,
        usableLanes: [1, 2],
        currentRaceId: 1,
        currentHeatId: 0,
        updatedAt: '2027-01-30T00:00:00.000Z',
      },
    ],
  },
});

/** Records every createMany and raw statement made inside the transaction. */
function setup(existing = 0, failOn?: string) {
  const calls: string[] = [];
  const tx: Record<string, unknown> = {
    competitionConfig: {
      upsert: jest.fn((args: unknown) => {
        calls.push('config');
        return args;
      }),
    },
    $executeRawUnsafe: jest.fn((sql: string) => {
      calls.push(`reset ${/"(\w+)"/.exec(sql)?.[1]}`);
      return Promise.resolve(1);
    }),
  };
  for (const name of [
    'racer',
    'car',
    'race',
    'voteCategory',
    'heatLane',
    'vote',
  ]) {
    tx[name] = {
      createMany: jest.fn(() => {
        calls.push(`load ${name}`);
        if (name === failOn) {
          return Promise.reject(
            new Error(
              'Invalid invocation\n  lots of noise\nUnique constraint failed',
            ),
          );
        }
        return Promise.resolve({ count: 1 });
      }),
    };
  }
  const prisma = {
    racer: { count: () => existing },
    car: { count: () => 0 },
    race: { count: () => 0 },
    heatLane: { count: () => 0 },
    vote: { count: () => 0 },
    voteCategory: { count: () => 0 },
    $transaction: jest.fn((arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (t: unknown) => Promise<unknown>)(tx)
        : Promise.resolve(arg),
    ),
  };
  const service = new BackupService(prisma as unknown as PrismaService);
  return { service, prisma, tx, calls };
}

describe('BackupService.restore (#94)', () => {
  it('refuses without the typed confirmation, before touching anything', async () => {
    const { service, prisma } = setup();
    await expect(service.restore(backupJson(), 'restore')).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses a backup that is not valid or is inconsistent', async () => {
    const { service, prisma } = setup();
    await expect(service.restore({ nope: 1 }, 'RESTORE')).rejects.toThrow(
      /not a derby backup/,
    );
    const bad = backupJson();
    bad.tables.car[0].racerId = 9;
    await expect(service.restore(bad, 'RESTORE')).rejects.toThrow(
      /car 1 points at racer 9/,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses a database that already has data with 409', async () => {
    const { service, prisma } = setup(3);
    await expect(service.restore(backupJson(), 'RESTORE')).rejects.toThrow(
      ConflictException,
    );
    // Only the counting transaction ran, never the restore.
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('loads tables parents-first, then settings, then resets id sequences', async () => {
    const { service, calls } = setup();
    const result = await service.restore(backupJson(), 'RESTORE');
    expect(calls.slice(0, 4)).toEqual([
      'load racer',
      'load car',
      'load race',
      'load heatLane',
    ]);
    expect(calls).toContain('config');
    expect(calls.indexOf('config')).toBeLessThan(calls.indexOf('reset Racer'));
    expect(calls.filter((c) => c.startsWith('reset'))).toEqual([
      'reset Racer',
      'reset Car',
      'reset Race',
      'reset VoteCategory',
      'reset HeatLane',
      'reset Vote',
    ]);
    expect(result.restored).toMatchObject({ racer: 1, car: 1, vote: 0 });
  });

  it('restores the settings row without its updatedAt', async () => {
    const { service, tx } = setup();
    await service.restore(backupJson(), 'RESTORE');
    const args = (tx.competitionConfig as { upsert: jest.Mock }).upsert.mock
      .calls[0] as [
      {
        where: unknown;
        update: Record<string, unknown>;
        create: Record<string, unknown>;
      },
    ];
    expect(args[0].where).toEqual({ id: 1 });
    expect(args[0].update).toEqual({
      numLanes: 4,
      usableLanes: [1, 2],
      currentRaceId: 1,
      currentHeatId: 0,
    });
    expect(args[0].create).toMatchObject({ id: 1, numLanes: 4 });
  });

  it('reports a database failure briefly as a 400', async () => {
    const { service } = setup(0, 'car');
    await expect(service.restore(backupJson(), 'RESTORE')).rejects.toThrow(
      /nothing was changed: Unique constraint failed$/,
    );
  });
});

describe('BackupService.createBackup', () => {
  it('collects every table in one transaction', async () => {
    const rows = (name: string) => [{ id: 1, name }];
    const findMany = (name: string) => ({
      findMany: jest.fn(() => rows(name)),
    });
    const prisma = {
      racer: findMany('racer'),
      car: findMany('car'),
      race: findMany('race'),
      voteCategory: findMany('voteCategory'),
      heatLane: findMany('heatLane'),
      vote: findMany('vote'),
      competitionConfig: findMany('config'),
      $transaction: jest.fn((ops: unknown[]) => Promise.resolve(ops)),
    };
    const backup = await new BackupService(
      prisma as unknown as PrismaService,
    ).createBackup();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(backup.version).toBe(1);
    expect(Object.keys(backup.tables)).toEqual([
      'racer',
      'car',
      'race',
      'voteCategory',
      'heatlane',
      'vote',
      'competitionConfig',
    ]);
    expect(backup.tables.heatlane).toEqual([{ id: 1, name: 'heatLane' }]);
  });
});
