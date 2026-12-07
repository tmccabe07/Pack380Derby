// Before #86, race generation filled empty lanes with placeholder racers and
// cars named "blank". They're no longer created, a migration removed them from
// the database, and scripts/load-db.ts uses these helpers to skip them when
// restoring an older export.
//
// A row is a placeholder only if every field matches what race generation
// wrote, so a real scout who happens to be named "Blank" is never dropped.
// Keep in step with migration 20261206130000_remove_blank_placeholders.

type Row = Record<string, unknown>;

export function isPlaceholderRacer(row: Row): boolean {
  return row.name === 'blank' && row.den === 'N/A' && row.rank === 'N/A';
}

export function isPlaceholderCar(row: Row): boolean {
  return (
    row.name === 'blank' &&
    row.weight === '0' &&
    row.year === 9999 &&
    row.image === 'blank'
  );
}

export interface PlaceholderFilterResult {
  rows: Row[];
  skipped: number;
}

/**
 * Drops pre-#86 placeholder rows from an export of one table.
 *
 * Racer and car rows are recognised by their own fields. Heat lane and vote
 * rows only carry a car id, so `carIds` must hold the ids of the cars already
 * loaded (with placeholders skipped); rows for any other car are dropped.
 * Other tables pass through unchanged.
 */
export function dropPlaceholderRows(
  delegate: string,
  rows: Row[],
  carIds?: ReadonlySet<number>,
): PlaceholderFilterResult {
  let keep: (row: Row) => boolean;
  switch (delegate) {
    case 'racer':
      keep = (row) => !isPlaceholderRacer(row);
      break;
    case 'car':
      keep = (row) => !isPlaceholderCar(row);
      break;
    case 'heatLane':
    case 'vote':
      if (!carIds) throw new Error(`Car ids are needed to load ${delegate}`);
      keep = (row) => carIds.has(row.carId as number);
      break;
    default:
      return { rows, skipped: 0 };
  }
  const kept = rows.filter(keep);
  return { rows: kept, skipped: rows.length - kept.length };
}
