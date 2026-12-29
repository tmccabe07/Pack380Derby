/** The packs already entered, sorted, for the pack box's suggestions (#103). */
export function packOptions(racers: Array<{ pack?: string | null }>): string[] {
  const packs = new Set<string>();
  for (const { pack } of racers) if (pack) packs.add(pack);
  return [...packs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
