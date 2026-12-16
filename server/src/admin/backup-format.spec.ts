import { BadRequestException } from '@nestjs/common';
import { Backup, findBackupProblems, parseBackup } from './backup-format';

const valid = () => ({
  version: 1,
  exportedAt: '2027-01-30T00:00:00.000Z',
  tables: {
    racer: [{ id: 1, name: 'A', racerType: 'cub' }],
    car: [{ id: 1, name: 'Car', weight: '5', racerId: 1 }],
    race: [{ id: 1, raceName: 'R' }],
    voteCategory: [{ id: 1, name: 'Best' }],
    heatlane: [{ id: 1, lane: 1, carId: 1, raceId: 1, heatId: 0 }],
    vote: [{ id: 1, score: 5, carId: 1, voterId: null, categoryId: 1 }],
  },
});

describe('parseBackup', () => {
  it('accepts a backup, with competitionConfig optional', () => {
    const backup = parseBackup(valid());
    expect(backup.tables.racer).toHaveLength(1);
    expect(backup.tables.competitionConfig).toBeUndefined();
  });

  it.each([null, 'text', [], {}, { tables: 5 }])(
    'rejects %j as not a backup',
    (raw) => {
      expect(() => parseBackup(raw)).toThrow(BadRequestException);
    },
  );

  it('rejects another version', () => {
    expect(() => parseBackup({ ...valid(), version: 2 })).toThrow(
      /Unsupported backup version 2/,
    );
  });

  it('names a table that is missing or not a list', () => {
    const raw = valid() as { tables: Record<string, unknown> };
    delete raw.tables.car;
    expect(() => parseBackup(raw)).toThrow(/"car" table/);
    raw.tables.car = [1, 2];
    expect(() => parseBackup(raw)).toThrow(/"car" table/);
  });
});

describe('findBackupProblems', () => {
  const backup = (): Backup => parseBackup(valid());

  it('finds nothing wrong with a consistent backup', () => {
    expect(findBackupProblems(backup())).toEqual([]);
  });

  it('allows a vote with no voter', () => {
    expect(findBackupProblems(backup())).toEqual([]);
  });

  it('reports a row with no id and a duplicate id', () => {
    const b = backup();
    b.tables.racer.push({ name: 'no id' }, { id: 1, name: 'dup' });
    const problems = findBackupProblems(b);
    expect(problems).toContain('A racer row has no whole-number id.');
    expect(problems).toContain('Two racer rows share id 1.');
  });

  it('reports rows that point at something missing', () => {
    const b = backup();
    b.tables.car[0].racerId = 9;
    b.tables.heatlane[0].raceId = 7;
    b.tables.vote[0].voterId = 4;
    const problems = findBackupProblems(b);
    expect(problems).toContain(
      'car 1 points at racer 9, which is not in the backup.',
    );
    expect(problems).toContain(
      'heatlane 1 points at race 7, which is not in the backup.',
    );
    expect(problems).toContain(
      'vote 1 points at racer 4, which is not in the backup.',
    );
  });
});
