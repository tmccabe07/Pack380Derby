#!/usr/bin/env ts-node
// Makes an anonymized copy of a database export so it can be used for
// testing or committed as a fixture. The real export is left untouched.
//
// Usage (from server/):
//   npx ts-node scripts/anonymize-export.ts [suffix] [--out <dir>]
//
//   suffix  The suffix given to export-db.ts. Reads ../data/<table>_<suffix>.json
//           (or ../data/<table>.json when omitted).
//   --out   Where to write the copies. Defaults to test/fixtures/ (committed).
//           Use a folder under ../data/ for a local-only test dataset.
import * as fs from 'fs';
import * as path from 'path';
import { anonymizeTable, EXPORT_TABLES } from '../src/data-export/anonymize';

function main() {
  const args = process.argv.slice(2);
  const outFlag = args.indexOf('--out');
  let outDir = path.resolve(__dirname, '../test/fixtures');
  if (outFlag !== -1) {
    if (!args[outFlag + 1]) {
      console.error('--out needs a directory');
      process.exit(1);
    }
    outDir = path.resolve(args[outFlag + 1]);
    args.splice(outFlag, 2);
  }
  const suffix = args[0] ? `_${args[0]}` : '';
  const inDir = path.resolve(__dirname, '../../data');

  // Writing into the export folder would overwrite the real export, which
  // is the only copy of the event's results.
  if (path.relative(inDir, outDir) === '') {
    console.error(
      `Refusing to overwrite the real export in ${inDir}. Pick another --out folder.`,
    );
    process.exit(1);
  }

  let written = 0;
  for (const table of EXPORT_TABLES) {
    const file = `${table}${suffix}.json`;
    const inPath = path.join(inDir, file);
    if (!fs.existsSync(inPath)) {
      console.warn(`Skipping ${table}: ${inPath} not found`);
      continue;
    }
    const rows: unknown = JSON.parse(fs.readFileSync(inPath, 'utf-8'));
    if (!Array.isArray(rows)) {
      console.error(`${inPath} must contain an array of objects`);
      process.exit(1);
    }
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, file);
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        anonymizeTable(table, rows as Record<string, unknown>[]),
        null,
        2,
      ) + '\n',
    );
    console.log(`Anonymized ${rows.length} ${table} rows -> ${outPath}`);
    written++;
  }

  if (written === 0) {
    console.error(`No export files found in ${inDir} for suffix "${suffix}"`);
    process.exit(1);
  }
}

main();
