export type Cell = string | number | null | undefined;

/**
 * Quotes a cell for CSV. Text that starts with =, +, - or @ would run as a
 * formula when opened in a spreadsheet, and names come from user input, so
 * those get a leading apostrophe.
 */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * A CSV file with a header row. Starts with a byte order mark so Excel reads
 * accented names as UTF-8.
 */
export function toCsv(header: string[], rows: Cell[][]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}
