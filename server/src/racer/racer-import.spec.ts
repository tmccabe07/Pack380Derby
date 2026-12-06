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
        { provide: PrismaService, useValue: { racer: { create } } },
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
