import { Prisma } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

// Checks that every fixture in server/test/fixtures/ matches the current
// Prisma schema, so scripts/load-db.ts can load it. Field rules come from the
// generated client (Prisma.dmmf), so this follows schema.prisma
// automatically: rename a column and any fixture still using the old name
// fails here instead of failing silently when someone tries to load it.
const FIXTURES_DIR = path.resolve(__dirname, '../../test/fixtures');

type Row = Record<string, unknown>;

/** Finds the Prisma model for a fixture file, e.g. heatlane_small.json -> HeatLane. */
function modelForFile(file: string) {
  const table = file.split('_')[0].toLowerCase();
  return Prisma.dmmf.datamodel.models.find(
    (m) => m.name.toLowerCase() === table,
  );
}

/** Lists fields the model doesn't have, and required fields a row is missing. */
export function schemaProblems(modelName: string, rows: Row[]): string[] {
  const model = Prisma.dmmf.datamodel.models.find((m) => m.name === modelName);
  if (!model) return [`no Prisma model named ${modelName}`];

  // Relation fields (kind 'object') aren't columns; createMany takes the
  // foreign key (carId) rather than the relation (car).
  const columns = model.fields.filter((f) => f.kind !== 'object');
  const known = new Set(columns.map((f) => f.name));
  const required = columns
    .filter((f) => f.isRequired && !f.hasDefaultValue)
    .map((f) => f.name);

  const problems = new Set<string>();
  for (const row of rows) {
    for (const field of Object.keys(row)) {
      if (!known.has(field)) problems.add(`unknown field "${field}"`);
    }
    for (const field of required) {
      if (!(field in row)) problems.add(`missing required field "${field}"`);
    }
  }
  return [...problems];
}

describe('schemaProblems', () => {
  it('accepts a row that matches the schema', () => {
    const row = {
      id: 1,
      raceName: 'Preliminary 1',
      raceType: 10,
      racerType: 'cub',
      numLanes: 4,
    };
    expect(schemaProblems('Race', [row])).toEqual([]);
  });

  it('reports unknown and missing required fields', () => {
    const row = {
      id: 1,
      raceName: 'P1',
      raceType: 10,
      rank: 'cub',
      numLanes: 4,
    };
    expect(schemaProblems('Race', [row])).toEqual([
      'unknown field "rank"',
      'missing required field "racerType"',
    ]);
  });

  it('does not require fields with defaults or optional fields', () => {
    // id has a default; den, rank are optional.
    expect(
      schemaProblems('Racer', [{ name: 'Racer 1', racerType: 'cub' }]),
    ).toEqual([]);
  });
});

describe('committed fixtures match the schema', () => {
  const files = fs.readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'));

  it('has fixtures to check', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)('%s', (file) => {
    const model = modelForFile(file);
    expect(model).toBeDefined();
    const rows = JSON.parse(
      fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf-8'),
    ) as Row[];
    expect(schemaProblems(model!.name, rows)).toEqual([]);
  });
});
