// Turns a real database export (from scripts/export-db.ts) into a dataset
// that is safe to commit as a test fixture: no scout names, no car photos.
//
// Each table has an allowlist of fields. Fields not listed are dropped, so a
// column added to the schema later (say, a parent email) is left out of
// fixtures until someone decides it is safe and adds it here.
//
// IDs and foreign keys are kept, so racers, cars, heats, results and votes
// still line up and the anonymized data behaves like the real event.

type Row = Record<string, unknown>;

// What to do with a field: keep it as-is, or replace it based on the row.
type FieldRule = 'keep' | ((row: Row) => unknown);

// Table names match the file prefixes written by scripts/export-db.ts.
export const ANONYMIZE_RULES: Record<string, Record<string, FieldRule>> = {
  racer: {
    id: 'keep',
    name: (row) => `Racer ${String(row.id)}`,
    den: 'keep',
    rank: 'keep',
    racerType: 'keep',
    pack: 'keep',
  },
  car: {
    id: 'keep',
    carNumber: 'keep',
    // Car names are often personal ("Timmy's Truck"), so replace them too.
    name: (row) => `Car ${String(row.id)}`,
    weight: 'keep',
    racerId: 'keep',
    year: 'keep',
    // Photos can show kids or family members.
    image: () => null,
    photoKey: () => null,
    thumbKey: () => null,
  },
  heatlane: {
    id: 'keep',
    lane: 'keep',
    result: 'keep',
    carId: 'keep',
    heatId: 'keep',
    raceId: 'keep',
    raceType: 'keep',
    racerType: 'keep',
  },
  race: {
    id: 'keep',
    raceName: 'keep',
    raceType: 'keep',
    racerType: 'keep',
    numLanes: 'keep',
  },
  voteCategory: {
    id: 'keep',
    name: 'keep',
    description: 'keep',
  },
  vote: {
    id: 'keep',
    score: 'keep',
    carId: 'keep',
    voterId: 'keep',
    categoryId: 'keep',
  },
};

export const EXPORT_TABLES = Object.keys(ANONYMIZE_RULES);

/** Anonymizes the rows of one exported table. Throws for unknown tables. */
export function anonymizeTable(table: string, rows: Row[]): Row[] {
  const rules = ANONYMIZE_RULES[table];
  if (!rules) {
    throw new Error(
      `No anonymize rules for table "${table}". Known tables: ${EXPORT_TABLES.join(', ')}`,
    );
  }
  return rows.map((row) => {
    const out: Row = {};
    for (const [field, rule] of Object.entries(rules)) {
      // Only emit fields the export actually had, so the output matches the
      // input's shape apart from the replaced and dropped fields.
      if (!(field in row)) continue;
      out[field] = rule === 'keep' ? row[field] : rule(row);
    }
    return out;
  });
}
