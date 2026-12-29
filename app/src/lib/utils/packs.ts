/** The packs already entered, sorted, for the pack box's suggestions (#103). */
export function packOptions(racers: Array<{ pack?: string | null }>): string[] {
  const packs = new Set<string>();
  for (const { pack } of racers) if (pack) packs.add(pack);
  return [...packs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** "380" reads as "Pack 380"; a named pack is shown as typed. */
export const packLabel = (pack?: string | null): string => (!pack ? "" : /^\d+$/.test(pack) ? `Pack ${pack}` : pack);

/** Whether a row belongs to the chosen pack. An empty choice means every pack. */
export const inPack = (row: { pack?: string | null }, chosen: string) => !chosen || row.pack === chosen;
