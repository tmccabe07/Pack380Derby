import { Test, TestingModule } from '@nestjs/testing';
import { RacerService } from './racer.service';
import { PrismaService } from '../prisma/prisma.service';

// Separate from racer.service.spec.ts, which doesn't compile yet (#140).
describe('RacerService.importRacersFromCSV', () => {
  let service: RacerService;
  const create = jest.fn();

  beforeEach(async () => {
    create.mockReset();
    create.mockImplementation(({ data }: { data: object }) =>
      Promise.resolve({ id: 1, ...data }),
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RacerService,
        {
          provide: PrismaService,
          useValue: {
            racer: { create },
            // No dens set up.
            competitionConfig: { findUnique: jest.fn() },
          },
        },
      ],
    }).compile();
    service = module.get<RacerService>(RacerService);
  });

  const importRows = (...rows: string[]) =>
    service.importRacersFromCSV(
      Buffer.from(['name,den,rank,racertype', ...rows].join('\n')),
    );
  const createdRanks = () =>
    create.mock.calls.map(
      ([{ data }]: [{ data: { name: string; rank: string } }]) => [
        data.name,
        data.rank,
      ],
    );

  it('imports scout ranks in any case, stored lowercase', async () => {
    const result = await importRows('Ann,1,Lion,cub', 'Ben,5,AOL,cub');
    expect(result).toEqual({ success: 2, failed: 0, errors: [] });
    expect(createdRanks()).toEqual([
      ['Ann', 'lion'],
      ['Ben', 'aol'],
    ]);
  });

  it('stores N/A or a blank rank for siblings and adults as their racer type', async () => {
    const result = await importRows(
      'Amy,sibling,N/A,sibling',
      'Bob,adult,n/a,adult',
      'Cat,sibling,,sibling',
      'Dan,adult,,Adult',
    );
    expect(result).toEqual({ success: 4, failed: 0, errors: [] });
    expect(createdRanks()).toEqual([
      ['Amy', 'sibling'],
      ['Bob', 'adult'],
      ['Cat', 'sibling'],
      ['Dan', 'adult'],
    ]);
  });

  it('accepts sibling and adult ranks, like the API', async () => {
    const result = await importRows(
      'Eve,sibling,Sibling,sibling',
      'Fay,adult,adult,adult',
    );
    expect(result.success).toBe(2);
    expect(createdRanks()).toEqual([
      ['Eve', 'sibling'],
      ['Fay', 'adult'],
    ]);
  });

  it('still requires a scout rank for cubs', async () => {
    const result = await importRows('Gus,1,N/A,cub', 'Hal,1,,cub');
    expect(result.success).toBe(0);
    expect(result.failed).toBe(2);
    expect(result.errors[0]).toContain('Invalid rank: N/A');
    expect(result.errors[1]).toContain('Invalid rank: .');
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects an unknown rank and lists the valid ones', async () => {
    const result = await importRows('Ivy,1,tigger,cub');
    expect(result.failed).toBe(1);
    expect(result.errors[0]).toContain(
      'Invalid rank: tigger. Must be one of: lion, tiger, wolf, bear, webelos, aol, sibling, adult. Siblings and adults can also use N/A or leave it blank.',
    );
  });

  it('rejects an unknown racer type before checking the rank', async () => {
    const result = await importRows('Jo,1,N/A,parent');
    expect(result.failed).toBe(1);
    expect(result.errors[0]).toContain('Invalid racerType: parent');
  });
});

describe('RacerService den rules (#206)', () => {
  const create = jest.fn();
  const update = jest.fn();
  const stored = {
    id: 1,
    name: 'Ann',
    den: '5',
    rank: 'wolf',
    racerType: 'cub',
  };
  const dens = [
    { number: 1, rank: 'lion' },
    { number: 5, rank: 'wolf' },
  ];
  let service: RacerService;

  beforeEach(async () => {
    create.mockReset().mockResolvedValue(stored);
    update.mockReset().mockResolvedValue(stored);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RacerService,
        {
          provide: PrismaService,
          useValue: {
            racer: {
              create,
              update,
              findUnique: jest.fn().mockResolvedValue(stored),
            },
            competitionConfig: {
              findUnique: jest.fn().mockResolvedValue({ dens }),
            },
          },
        },
      ],
    }).compile();
    service = module.get<RacerService>(RacerService);
  });

  it('imports a cub with the rank taken from the den', async () => {
    const result = await service.importRacersFromCSV(
      Buffer.from('name,den,rank,racertype\nAnn,Den 5,,cub'),
    );
    expect(result.success).toBe(1);
    expect(create).toHaveBeenCalledWith({
      data: { name: 'Ann', den: '5', rank: 'wolf', racerType: 'cub' },
    });
  });

  it('reports rows with a missing, unknown or mismatched den', async () => {
    const result = await service.importRacersFromCSV(
      Buffer.from(
        'name,den,rank,racertype\nA,,wolf,cub\nB,9,wolf,cub\nC,1,wolf,cub',
      ),
    );
    expect(result.failed).toBe(3);
    expect(result.errors[0]).toContain('Den is required');
    expect(result.errors[1]).toContain("isn't set up");
    expect(result.errors[2]).toContain('Den 1 is a lion den, not wolf.');
    expect(create).not.toHaveBeenCalled();
  });

  it('checks an update against the stored racer', async () => {
    await expect(service.update(1, { rank: 'lion' } as never)).rejects.toThrow(
      'Den 5 is a wolf den, not lion.',
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('does not require a den for siblings', async () => {
    await service.createRacer({
      name: 'Sib',
      den: '',
      rank: 'sibling',
      racerType: 'sibling',
    });
    expect(create).toHaveBeenCalled();
  });
});

describe('RacerService multi-pack rules (#103)', () => {
  const create = jest.fn();
  const update = jest.fn();
  // Entered before multi-pack was turned on, so there is no pack.
  const stored = {
    id: 1,
    name: 'Ann',
    den: '5',
    rank: 'wolf',
    racerType: 'cub',
    pack: null,
  };
  let service: RacerService;

  beforeEach(async () => {
    create.mockReset().mockResolvedValue(stored);
    update.mockReset().mockResolvedValue(stored);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RacerService,
        {
          provide: PrismaService,
          useValue: {
            racer: {
              create,
              update,
              findUnique: jest.fn().mockResolvedValue(stored),
            },
            competitionConfig: {
              // The den list is ignored while multi-pack is on.
              findUnique: jest.fn().mockResolvedValue({
                multiPack: true,
                dens: [{ number: 1, rank: 'lion' }],
              }),
            },
          },
        },
      ],
    }).compile();
    service = module.get<RacerService>(RacerService);
  });

  const cub = { name: 'Bo', rank: 'bear', racerType: 'cub' };

  it('needs a pack and no den for a cub', async () => {
    await service.createRacer({ ...cub, pack: 'Pack 12' } as never);
    expect(create).toHaveBeenCalledWith({
      data: { ...cub, pack: '12' },
    });
  });

  it('rejects a cub without a pack', async () => {
    await expect(
      service.createRacer({ ...cub, pack: ' ' } as never),
    ).rejects.toThrow('Pack is required');
    expect(create).not.toHaveBeenCalled();
  });

  it('does not require a pack for siblings', async () => {
    await service.createRacer({
      name: 'Sib',
      rank: 'sibling',
      racerType: 'sibling',
    } as never);
    expect(create).toHaveBeenCalled();
  });

  it('requires a pack to update a cub that has none', async () => {
    await expect(service.update(1, { name: 'Annie' } as never)).rejects.toThrow(
      'Pack is required',
    );
    await service.update(1, { pack: '#7' } as never);
    expect(update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { pack: '7' },
    });
  });

  it('imports the pack column, leaving the den blank', async () => {
    const result = await service.importRacersFromCSV(
      Buffer.from(
        'name,den,rank,racertype,pack\nA,,wolf,cub,Pack 9\nB,,wolf,cub,\nC,,,cub,9',
      ),
    );
    expect(result.success).toBe(1);
    expect(result.errors[0]).toContain('Pack is required');
    expect(result.errors[1]).toContain('Invalid rank');
    expect(create).toHaveBeenCalledWith({
      data: { name: 'A', den: '', rank: 'wolf', racerType: 'cub', pack: '9' },
    });
  });
});
