/**
 * The pack's dens for the year, each with its one rank, and the rules for a
 * cub's den (#206, docs/decisions/0027-configured-dens.md).
 */

export const DEN_RANKS = [
  'lion',
  'tiger',
  'wolf',
  'bear',
  'webelos',
  'aol',
] as const;

export const MAX_DEN_NUMBER = 999;

export type Den = { number: number; rank: string };

/** The number in "5", "Den 5" or "den #5", or null for anything else. */
export function denNumber(den: string): number | null {
  const match = /^(?:den)?\s*#?\s*(\d+)$/i.exec(den.trim());
  return match ? Number(match[1]) : null;
}

/** A problem with a den list, in words an organizer can act on, or null. */
export function denListProblem(dens: Den[]): string | null {
  const seen = new Set<number>();
  for (const { number, rank } of dens) {
    if (!Number.isInteger(number) || number < 1 || number > MAX_DEN_NUMBER) {
      return `Den numbers must be whole numbers from 1 to ${MAX_DEN_NUMBER}.`;
    }
    if (!(DEN_RANKS as readonly string[]).includes(rank)) {
      return `Den ${number} needs a rank: ${DEN_RANKS.join(', ')}.`;
    }
    if (seen.has(number)) {
      return `Den ${number} is listed twice. A den has one rank.`;
    }
    seen.add(number);
  }
  return null;
}

/**
 * Checks a cub's den and rank, and returns them as they should be stored.
 * A blank rank is taken from the den. Until the organizer sets up dens, any
 * den text is accepted so check-in isn't blocked.
 */
export function resolveCubDen(
  dens: Den[],
  den: string | null | undefined,
  rank: string | null | undefined,
): { den: string; rank: string } {
  const text = (den ?? '').trim();
  const cubRank = (rank ?? '').trim();
  if (!text) throw new Error('Den is required for cubs.');
  if (dens.length === 0) return { den: text, rank: cubRank };

  const number = denNumber(text);
  const match = dens.find((d) => d.number === number);
  if (!match) {
    throw new Error(
      `Den "${text}" isn't set up. Dens: ${dens.map((d) => d.number).join(', ')}.`,
    );
  }
  if (cubRank && cubRank !== match.rank) {
    throw new Error(
      `Den ${match.number} is a ${match.rank} den, not ${cubRank}.`,
    );
  }
  return { den: String(match.number), rank: match.rank };
}
