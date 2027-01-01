import { parseWeightText } from '../car/car-weight';

/**
 * Turns the text weight of a car row from an older backup or export into a
 * number (#221). A value that can't be read is left as it is, for the caller
 * to report.
 */
export function convertTextWeight(
  row: Record<string, unknown>,
): Record<string, unknown> {
  if (typeof row.weight !== 'string') return row;
  const weight = parseWeightText(row.weight);
  return weight === undefined ? row : { ...row, weight };
}
