/** One of the pack's dens this year and its rank (#206). */
export interface Den {
  number: number;
  rank: string;
}

export const densForRank = (dens: Den[], rank: string) => dens.filter((d) => d.rank === rank);

/**
 * The den to keep when the rank is `rank`: a configured den of another rank is
 * cleared. With no dens set up the den is free text, so it is left alone.
 */
export function denForRank(dens: Den[], rank: string, den: string): string {
  if (dens.length === 0) return den;
  return densForRank(dens, rank).some((d) => String(d.number) === den) ? den : "";
}
