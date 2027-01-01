import { BadRequestException } from '@nestjs/common';
import { BACKUP_TABLES } from '../data-export/tables';
import { convertTextWeight } from '../data-export/car-rows';

export const BACKUP_VERSION = 1;
/** The word an organizer types to confirm a restore. */
export const RESTORE_CONFIRMATION = 'RESTORE';

export type Row = Record<string, unknown>;

/** A full backup: every table's rows, with their original ids. */
export interface Backup {
  version: number;
  exportedAt: string;
  tables: Record<string, Row[]>;
}

const isRow = (value: unknown): value is Row =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Checks that an uploaded file looks like a backup and returns it typed.
 * Throws 400 with a message an organizer can act on.
 */
export function parseBackup(raw: unknown): Backup {
  if (!isRow(raw) || !isRow(raw.tables)) {
    throw new BadRequestException(
      'This file is not a derby backup (no "tables" section).',
    );
  }
  if (raw.version !== BACKUP_VERSION) {
    throw new BadRequestException(
      `Unsupported backup version ${String(raw.version)}; this server restores version ${BACKUP_VERSION}.`,
    );
  }
  const tables: Record<string, Row[]> = {};
  for (const { key, optional } of BACKUP_TABLES) {
    const rows = raw.tables[key];
    if (rows === undefined && optional) continue;
    if (!Array.isArray(rows) || !rows.every(isRow)) {
      throw new BadRequestException(
        `The backup's "${key}" table is missing or is not a list of rows.`,
      );
    }
    tables[key] = rows;
  }
  // Backups from before car numbers existed (#93) have none. Those cars were
  // numbered by their id, so keep them that way.
  // Backups from before weight was a number (#221) hold it as text.
  tables.car = tables.car.map((car) =>
    convertTextWeight(
      car.carNumber === undefined ? { ...car, carNumber: car.id } : car,
    ),
  );
  return {
    version: BACKUP_VERSION,
    exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
    tables,
  };
}

/** Reads a numeric field, or undefined when it isn't an integer. */
const int = (row: Row, field: string): number | undefined =>
  Number.isInteger(row[field]) ? (row[field] as number) : undefined;

/**
 * Finds rows whose ids are missing or duplicated, or that point at a row not
 * in the backup. Catching these up front gives a clear message instead of a
 * database foreign-key error halfway through a restore.
 */
export function findBackupProblems(backup: Backup): string[] {
  const problems: string[] = [];
  const ids: Record<string, Set<number>> = {};
  for (const { key } of BACKUP_TABLES) {
    if (key === 'competitionConfig') continue;
    ids[key] = new Set();
    for (const row of backup.tables[key] ?? []) {
      const id = int(row, 'id');
      if (id === undefined) {
        problems.push(`A ${key} row has no whole-number id.`);
      } else if (ids[key].has(id)) {
        problems.push(`Two ${key} rows share id ${id}.`);
      } else {
        ids[key].add(id);
      }
    }
  }

  // Over the limit is allowed here: a restore brings back what was recorded.
  for (const row of backup.tables.car ?? []) {
    if (typeof row.weight !== 'number') {
      problems.push(
        `Car ${String(row.id)} has a weight that is not a number: ${JSON.stringify(row.weight)}.`,
      );
    }
  }

  const numbers = new Set<number>();
  for (const row of backup.tables.car ?? []) {
    const n = int(row, 'carNumber');
    if (n === undefined || n < 1) {
      problems.push(`Car ${String(row.id)} has no valid car number.`);
    } else if (numbers.has(n)) {
      problems.push(`Two cars share car number ${n}.`);
    } else {
      numbers.add(n);
    }
  }

  const references: Array<[string, string, string, boolean]> = [
    // [table, field, table it points at, may be empty]
    ['car', 'racerId', 'racer', false],
    ['heatlane', 'carId', 'car', false],
    ['heatlane', 'raceId', 'race', false],
    ['vote', 'carId', 'car', false],
    ['vote', 'categoryId', 'voteCategory', false],
    ['vote', 'voterId', 'racer', true],
    // Winner override (#189). Backups from before it existed have no field.
    ['voteCategory', 'winnerCarId', 'car', true],
  ];
  for (const [table, field, target, nullable] of references) {
    for (const row of backup.tables[table] ?? []) {
      const value = row[field];
      if ((value === null || value === undefined) && nullable) continue;
      const id = int(row, field);
      if (id === undefined || !ids[target].has(id)) {
        problems.push(
          `${table} ${String(row.id)} points at ${target} ${String(value)}, which is not in the backup.`,
        );
      }
    }
  }
  return problems;
}
