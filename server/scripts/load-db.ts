#!/usr/bin/env ts-node
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import { resetIdSequenceSql, resolveModel } from '../src/data-export/restore';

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
  const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  if (!Array.isArray(data)) {
    console.error('JSON file must contain an array of objects');
    process.exit(1);
  }

  console.log(`Loading data from table: ${table}`);
  // Clear table before loading
  // @ts-ignore
  await prisma[table].deleteMany({});

  // Insert data
  // @ts-ignore
  await prisma[table].createMany({ data });
  // Exported rows keep their ids, which doesn't move the id sequence. Point
  // it past the highest id so the next normal insert doesn't collide.
  if (model.autoincrementId) {
    await prisma.$executeRawUnsafe(resetIdSequenceSql(model.table));
  }
  console.log(`Loaded ${data.length} records into ${table}`);
}

main().finally(() => prisma.$disconnect());
