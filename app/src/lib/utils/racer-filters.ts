import { Racer, RacerType, RankType } from "@/lib/api/racers";

/** Empty string means "any". Division is the racer type: cub, sibling or adult. */
export interface RacerFilters {
  division: string;
  rank: string;
  den: string;
  /** Used instead of den in a multi-pack event (#103). */
  pack?: string;
}

export const NO_FILTERS: RacerFilters = { division: "", rank: "", den: "", pack: "" };

export const hasFilters = (f: RacerFilters) => Boolean(f.division || f.rank || f.den || f.pack);

/** True when the racer matches every filter that is set (#94). */
export function matchesRacerFilters(racer: Racer | undefined, f: RacerFilters): boolean {
  if (!hasFilters(f)) return true;
  if (!racer) return false;
  if (f.division && racer.racerType !== f.division) return false;
  if (f.rank && racer.rank !== f.rank) return false;
  if (f.den && (racer.den ?? "") !== f.den) return false;
  if (f.pack && racer.pack !== f.pack) return false;
  return true;
}

/**
 * The dens present in the list, sorted, for the den dropdown. Only racers who
 * match the chosen division and rank count, so the dropdown never offers a den
 * that would show nothing.
 */
export function denOptions(racers: Array<Racer | undefined>, f: RacerFilters = NO_FILTERS): string[] {
  const dens = new Set<string>();
  for (const r of racers) {
    if (r?.den && matchesRacerFilters(r, { ...f, den: "" })) dens.add(r.den);
  }
  return [...dens].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/**
 * Ranks that can occur in a division: sibling and adult are their own
 * divisions, so they never apply to cubs, and cub ranks never apply to
 * siblings or adults. With no division chosen, every rank is offered.
 * "cub" is a division, not a rank, so it is never offered as a rank.
 */
export function ranksForDivision(division: string): RankType[] {
  const all = Object.values(RankType).filter((r) => r !== RankType.Cub);
  if (division === RacerType.SIBLING) return [RankType.Sibling];
  if (division === RacerType.ADULT) return [RankType.Adult];
  if (division === RacerType.CUB) return all.filter((r) => r !== RankType.Sibling && r !== RankType.Adult);
  return all;
}

/**
 * Applies a filter change. A rank the new division can't have is cleared, and
 * so is the den when the division or rank changes, since the den choices
 * depend on them.
 */
export function changeFilter(f: RacerFilters, key: keyof RacerFilters, value: string): RacerFilters {
  const next = { ...f, [key]: value };
  if (key === "division" && next.rank && !ranksForDivision(value).includes(next.rank as RankType)) {
    next.rank = "";
  }
  if (key === "division" || key === "rank") {
    next.den = "";
    next.pack = "";
  }
  return next;
}
