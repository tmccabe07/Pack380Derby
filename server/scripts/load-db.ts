#!/usr/bin/env ts-node
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { resetIdSequenceSql, resolveModel } from '../src/data-export/restore';
import { dropPlaceholderRows } from '../src/data-export/placeholders';
import { convertTextWeight } from '../src/data-export/car-rows';

const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: load-db.ts <filename|path> <table>');
    process.exit(1);
  }
  const [filename, tableArg] = args;
  // Case-insensitive, so the export file prefix (e.g. heatlane) works too.
  const model = resolveModel(tableArg);
  const table = model.delegate;
  // A bare filename loads an export from ../data/; anything with a folder in
  // it (e.g. test/fixtures/car_small.json) is resolved from the current
  // directory, so committed fixtures can be loaded too.
  const hasDir = path.basename(filename) !== filename;
  const filePath = hasDir
    ? path.resolve(filename)
    : path.resolve(__dirname, '../../data', filename);
  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as unknown;
  if (!Array.isArray(data)) {
    console.error('JSON file must contain an array of objects');
    process.exit(1);
  }

  // Exports from before #86 contain placeholder "blank" racers and cars, and
  // heat lanes and votes that point at them. Skip them. Heat lanes and votes
  // are matched against the cars already loaded, so load cars first.
  let carIds: Set<number> | undefined;
  if (table === 'heatLane' || table === 'vote') {
    const cars = await prisma.car.findMany({ select: { id: true } });
    if (cars.length === 0) {
      console.error(`Load the car table before ${table}.`);
      process.exit(1);
    }
    carIds = new Set(cars.map((c) => c.id));
  }
  const { rows, skipped } = dropPlaceholderRows(
    table,
    data as Record<string, unknown>[],
    carIds,
  );
  if (skipped > 0) {
    console.log(
      table === 'heatLane' || table === 'vote'
        ? `Skipping ${skipped} rows for cars not in the car table (pre-#86 placeholder cars)`
        : `Skipping ${skipped} placeholder "blank" rows (pre-#86)`,
    );
  }

  // Exports from before car numbers (#93) have none; those cars were
  // numbered by their id. Exports from before #221 hold weight as text.
  const toInsert =
    table === 'car'
      ? rows.map((r) =>
          convertTextWeight(
            r.carNumber === undefined ? { ...r, carNumber: r.id } : r,
          ),
        )
      : rows;
  // Checked before the table is cleared, so a bad file changes nothing.
  const badCar =
    table === 'car'
      ? toInsert.find((r) => typeof r.weight !== 'number')
      : undefined;
  if (badCar) {
    console.error(
      `Car ${String(badCar.id)} has a weight that is not a number: ${JSON.stringify(badCar.weight)}`,
    );
    process.exit(1);
  }

  console.log(`Loading data from table: ${table}`);
  // Clear table before loading
  // @ts-ignore
  await prisma[table].deleteMany({});

  // Insert data
  // @ts-ignore
  await prisma[table].createMany({ data: toInsert });
  // Exported rows keep their ids, which doesn't move the id sequence. Point
  // it past the highest id so the next normal insert doesn't collide.
  if (model.autoincrementId) {
    await prisma.$executeRawUnsafe(resetIdSequenceSql(model.table));
  }
  console.log(`Loaded ${rows.length} records into ${table}`);
}

main().finally(() => prisma.$disconnect());
