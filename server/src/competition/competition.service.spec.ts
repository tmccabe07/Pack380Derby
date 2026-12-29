import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import {
  CompetitionService,
  CompetitionSettings,
  DEFAULT_SETTINGS,
  resolveSettings,
} from './competition.service';

describe('resolveSettings', () => {
  const current: CompetitionSettings = {
    numLanes: 6,
    usableLanes: [1, 2, 3, 5, 6],
    semifinalMultiplier: 2,
    finalMultiplier: 1,
    dens: [],
    multiPack: false,
  };

  it('keeps current values for omitted fields', () => {
    expect(resolveSettings(current, {})).toEqual(current);
  });

  it('sorts usable lanes', () => {
    expect(
      resolveSettings(current, { usableLanes: [4, 1, 2] }).usableLanes,
    ).toEqual([1, 2, 4]);
  });

  it.each([[[0]], [[5]], [[1, 2, 7]], [[1.5]]])(
    'rejects usable lanes %j outside 1..numLanes (4)',
    (usableLanes) => {
      expect(() =>
        resolveSettings(current, { numLanes: 4, usableLanes }),
      ).toThrow(BadRequestException);
    },
  );

  it('rejects empty and duplicate usable lanes', () => {
    expect(() => resolveSettings(current, { usableLanes: [] })).toThrow(
      BadRequestException,
    );
    expect(() => resolveSettings(current, { usableLanes: [1, 1] })).toThrow(
      BadRequestException,
    );
  });

  it.each([0, 7, 2.5])('rejects numLanes %p', (numLanes) => {
    expect(() => resolveSettings(current, { numLanes })).toThrow(
      BadRequestException,
    );
  });

  it('drops lanes above a reduced lane count when usable lanes are omitted', () => {
    expect(resolveSettings(current, { numLanes: 4 }).usableLanes).toEqual([
      1, 2, 3,
    ]);
  });

  it('falls back to all lanes when none remain after reducing the lane count', () => {
    const onlyHighLanes = { ...current, usableLanes: [5, 6] };
    expect(resolveSettings(onlyHighLanes, { numLanes: 3 }).usableLanes).toEqual(
      [1, 2, 3],
    );
  });

  it('accepts whole-number multipliers of at least 1', () => {
    expect(
      resolveSettings(current, { semifinalMultiplier: 3, finalMultiplier: 2 }),
    ).toMatchObject({ semifinalMultiplier: 3, finalMultiplier: 2 });
  });

  it.each([0, 0.5, 1.5, NaN])('rejects multiplier %p', (multiplier) => {
    expect(() =>
      resolveSettings(current, { semifinalMultiplier: multiplier }),
    ).toThrow(BadRequestException);
    expect(() =>
      resolveSettings(current, { finalMultiplier: multiplier }),
    ).toThrow(BadRequestException);
  });
});

describe('validation messages', () => {
  const current: CompetitionSettings = { ...DEFAULT_SETTINGS };

  // Messages are shown to volunteers as-is, so check the exact wording.
  it.each([
    [
      'one lane above the lane count',
      { numLanes: 5, usableLanes: [1, 3, 4, 5, 6] },
      "Lane 6 isn't on a 5-lane track. Usable lanes must be between 1 and 5. Remove lane 6 or increase the number of lanes.",
    ],
    [
      'several lanes above the lane count',
      { numLanes: 4, usableLanes: [6, 1, 5] },
      "Lanes 5 and 6 aren't on a 4-lane track. Usable lanes must be between 1 and 4. Remove them or increase the number of lanes.",
    ],
    [
      'a duplicate lane',
      { usableLanes: [1, 2, 1] },
      'Lane 1 is listed more than once. List each usable lane once.',
    ],
    [
      'an empty lane list',
      { usableLanes: [] },
      'At least one lane must be usable. Enter lane numbers separated by commas, for example 1,2,3,4.',
    ],
    [
      'lane 0',
      { usableLanes: [0, 1] },
      'Lane numbers must be whole numbers starting at 1. Enter lane numbers separated by commas, for example 1,2,3,4.',
    ],
    ['too many lanes', { numLanes: 9 }, 'The track can have 1 to 6 lanes.'],
    [
      'a fractional multiplier',
      { finalMultiplier: 1.5 },
      'Multipliers must be whole numbers of 1 or more (the number of full heats that advance).',
    ],
  ])('explains %s', (_case, changes: Partial<CompetitionSettings>, message) => {
    expect(() => resolveSettings(current, changes)).toThrow(message);
  });
});

describe('CompetitionService', () => {
  let service: CompetitionService;
  // Fake single-row table backing the mocked Prisma client.
  let row: (CompetitionSettings & { id: number }) | null;
  let upsert: jest.Mock;

  const createService = async () => {
    const module = await Test.createTestingModule({
      providers: [
        CompetitionService,
        { provide: PrismaService, useValue: { competitionConfig: { upsert } } },
      ],
    }).compile();
    return module.get(CompetitionService);
  };

  beforeEach(async () => {
    row = null;
    type UpsertArgs = {
      create: CompetitionSettings & { id: number };
      update: Partial<CompetitionSettings>;
    };
    upsert = jest.fn(({ create, update }: UpsertArgs) => {
      row = row ? { ...row, ...update } : { ...create };
      return Promise.resolve({ ...row, updatedAt: new Date() });
    });
    service = await createService();
  });

  it('creates the row with defaults on first startup', async () => {
    await service.onModuleInit();
    expect(row).toMatchObject(DEFAULT_SETTINGS);
    expect(service.getConfig()).toEqual({
      ...DEFAULT_SETTINGS,
      usableLaneCount: 6,
    });
  });

  it('loads the stored row on startup', async () => {
    row = {
      id: 1,
      numLanes: 4,
      usableLanes: [1, 2, 4],
      semifinalMultiplier: 3,
      finalMultiplier: 1,
      dens: [],
      multiPack: false,
    };
    await service.onModuleInit();
    expect(service.getNumLanes()).toBe(4);
    expect(service.getUsableLanes()).toEqual([1, 2, 4]);
    expect(service.getUsableLaneCount()).toBe(3);
    expect(service.getSemifinalMultiplier()).toBe(3);
  });

  it('writes changes through to the database', async () => {
    await service.onModuleInit();
    const result = await service.updateConfig({
      numLanes: 4,
      usableLanes: [1, 2, 3, 4],
    });

    expect(row).toMatchObject({ numLanes: 4, usableLanes: [1, 2, 3, 4] });
    expect(result).toMatchObject({ numLanes: 4, usableLaneCount: 4 });
    expect(service.getNumLanes()).toBe(4);
  });

  it('does not write or change settings when validation fails', async () => {
    await service.onModuleInit();
    upsert.mockClear();

    await expect(
      service.updateConfig({ numLanes: 4, usableLanes: [5] }),
    ).rejects.toThrow(BadRequestException);
    expect(upsert).not.toHaveBeenCalled();
    expect(service.getNumLanes()).toBe(6);
  });

  it('keeps the previous settings when the database write fails', async () => {
    await service.onModuleInit();
    upsert.mockRejectedValueOnce(new Error('db down'));

    await expect(service.updateConfig({ numLanes: 4 })).rejects.toThrow(
      'db down',
    );
    expect(service.getNumLanes()).toBe(6);

    // Later updates still go through.
    await service.updateConfig({ numLanes: 5 });
    expect(service.getNumLanes()).toBe(5);
  });

  it('applies concurrent updates in order without losing either', async () => {
    await service.onModuleInit();
    await Promise.all([
      service.updateConfig({ numLanes: 4 }),
      service.updateConfig({ semifinalMultiplier: 3 }),
    ]);
    expect(service.getConfig()).toMatchObject({
      numLanes: 4,
      semifinalMultiplier: 3,
    });
  });

  it('returns copies so callers cannot mutate the cached lanes', async () => {
    await service.onModuleInit();
    service.getUsableLanes().push(99);
    service.getConfig().usableLanes.push(99);
    expect(service.getUsableLanes()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('resolveSettings dens (#206)', () => {
  const current = { ...DEFAULT_SETTINGS, dens: [{ number: 1, rank: 'lion' }] };

  it('keeps the den list when it is omitted', () => {
    expect(resolveSettings(current, {}).dens).toEqual(current.dens);
  });

  it('replaces the whole list, sorted by number', () => {
    const dens = [
      { number: 7, rank: 'bear' },
      { number: 2, rank: 'wolf' },
    ];
    expect(resolveSettings(current, { dens }).dens).toEqual([dens[1], dens[0]]);
  });

  it('rejects a den listed with two ranks', () => {
    const dens = [
      { number: 2, rank: 'wolf' },
      { number: 2, rank: 'bear' },
    ];
    expect(() => resolveSettings(current, { dens })).toThrow(
      BadRequestException,
    );
  });
});

describe('resolveSettings multiPack (#103)', () => {
  it('turns multi-pack on and keeps it when omitted', () => {
    const on = resolveSettings(DEFAULT_SETTINGS, { multiPack: true });
    expect(on.multiPack).toBe(true);
    expect(resolveSettings(on, {}).multiPack).toBe(true);
    expect(resolveSettings(on, { multiPack: false }).multiPack).toBe(false);
  });
});
