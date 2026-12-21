// Helpers for scripts/load-db.ts, which restores a table from an export.
//
// Exports keep their original ids, and Postgres doesn't move a table's id
// sequence when rows are inserted with explicit ids. After a restore the
// sequence has to be reset, or the next normal insert into that table fails
// with "Unique constraint failed on the fields: (id)".
import { Prisma } from '@prisma/client';

/** The parts of Prisma's model metadata used here. */
export interface ModelInfo {
  name: string;
  dbName: string | null;
  fields: ReadonlyArray<{ isId: boolean; default?: unknown }>;
}

export interface RestoreModel {
  /** Prisma client property, e.g. `heatLane`. */
  delegate: string;
  /** Database table name, e.g. `HeatLane`. */
  table: string;
  /** Whether the id comes from a sequence that needs resetting. */
  autoincrementId: boolean;
}

const isAutoincrement = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (value as { name?: unknown }).name === 'autoincrement';

/**
 * Finds the model for a table name given on the command line, ignoring case,
 * so `heatlane` (the export file prefix), `heatLane` and `HeatLane` all work.
 */
export function resolveModel(
  name: string,
  models: readonly ModelInfo[] = Prisma.dmmf.datamodel.models,
): RestoreModel {
  const model = models.find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (!model) {
    throw new Error(
      `Unknown table "${name}". Expected one of: ${models.map((m) => m.name).join(', ')}`,
    );
  }
  return {
    delegate: model.name.charAt(0).toLowerCase() + model.name.slice(1),
    table: model.dbName ?? model.name,
    autoincrementId: model.fields.some(
      (f) => f.isId && isAutoincrement(f.default),
    ),
  };
}

/**
 * SQL that points the table's id sequence just past its highest id, so the
 * next insert gets MAX(id) + 1, or 1 if the table is empty.
 */
export function resetIdSequenceSql(table: string): string {
  // The name is interpolated into SQL, so only allow plain identifiers. In
  // practice it always comes from Prisma's model list, not from user input.
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)) {
    throw new Error(`Invalid table name: ${table}`);
  }
  return (
    `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), ` +
    `COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM "${table}"`
  );
}
