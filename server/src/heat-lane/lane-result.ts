/**
 * A lane's result is its finishing place (1, 2, 3...). `null` means the lane
 * has not been scored yet (#85).
 *
 * Older clients and CSV imports send 0 for "not run", so 0 is still accepted
 * and stored as null. `undefined` stays undefined so partial updates leave
 * the stored result alone.
 */
export function toStoredResult(
  result: number | null | undefined,
): number | null | undefined {
  if (result === undefined) return undefined;
  return result === 0 || result === null ? null : result;
}
