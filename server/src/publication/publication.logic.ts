import { RaceStage } from '../common/types/race.types';

export const DIVISIONS = ['cub', 'sibling', 'adult'] as const;

/** Rounds the organizer publishes. Preliminary results are always public. */
export const PUBLISHABLE_STAGES = [
  RaceStage.SEMIFINAL,
  RaceStage.FINAL,
] as const;
export type PublishableStage = (typeof PUBLISHABLE_STAGES)[number];

/** Race types hidden along with each publishable round, dead heats and run-offs included. */
export const STAGE_RACE_TYPES: Record<PublishableStage, RaceStage[]> = {
  [RaceStage.SEMIFINAL]: [RaceStage.SEMIFINAL, RaceStage.SEMI_DEADHEAT],
  [RaceStage.FINAL]: [RaceStage.FINAL, RaceStage.FINAL_DEADHEAT],
};

export interface HiddenRound {
  racerType: string;
  raceTypes: RaceStage[];
}

export const publishedKey = (racerType: string, stage: number): string =>
  `${racerType}:${stage}`;

/** Rounds not yet published, for every division. Empty for organizers. */
export function hiddenRounds(published: readonly string[]): HiddenRound[] {
  return DIVISIONS.flatMap((racerType) =>
    PUBLISHABLE_STAGES.filter(
      (stage) => !published.includes(publishedKey(racerType, stage)),
    ).map((stage) => ({ racerType, raceTypes: STAGE_RACE_TYPES[stage] })),
  );
}

/**
 * Best of the rest has its own switch, kept in the same list as "cub:best".
 * It is only awarded to cub scouts, so there is one switch for all six ranks.
 */
export const BEST_OF_THE_REST_KEY = 'cub:best';

export function bestOfTheRestHidden(published: readonly string[]): boolean {
  return !published.includes(BEST_OF_THE_REST_KEY);
}

/** The six cub ranks Best of the Rest is awarded in. */
export const CUB_RANKS = [
  'lion',
  'tiger',
  'wolf',
  'bear',
  'webelos',
  'aol',
] as const;

/** The car the organizer picked for each tied rank, e.g. { wolf: 17 }. */
export type BestOfTheRestPicks = Record<string, number>;

/** Reads picks saved as JSON, dropping anything that isn't rank to car id. */
export function parsePicks(value: unknown): BestOfTheRestPicks {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, number] =>
      Number.isInteger(entry[1]),
    ),
  );
}

/**
 * The picked car if it is still one of the tied cars. A pick for a car that
 * is no longer tied (results changed) is ignored, as is any pick when nobody
 * is tied.
 */
export function validPick(
  tiedCarIds: readonly number[],
  pick: number | undefined,
): number | undefined {
  return tiedCarIds.length > 1 &&
    pick !== undefined &&
    tiedCarIds.includes(pick)
    ? pick
    : undefined;
}

/** Ranks whose tie has no valid pick yet, so Best of the Rest can't be published. */
export function unresolvedTieRanks(
  carIdsByRank: Record<string, readonly number[]>,
  picks: BestOfTheRestPicks,
): string[] {
  return Object.entries(carIdsByRank)
    .filter(
      ([rank, ids]) =>
        ids.length > 1 && validPick(ids, picks[rank]) === undefined,
    )
    .map(([rank]) => rank);
}

export type WithTie<T> = T & { tied: boolean; winner?: boolean };

/**
 * Marks ties on a rank's results. Organizers get every tied car, with the
 * picked one flagged as the winner so they can change it. Everyone else gets
 * only the picked car once there is a valid pick.
 */
export function applyPick<T extends { carId: number }>(
  entries: readonly T[],
  pick: number | undefined,
  organizer: boolean,
): WithTie<T>[] {
  const valid = validPick(
    entries.map((e) => e.carId),
    pick,
  );
  if (valid === undefined) {
    return entries.map((e) => ({ ...e, tied: entries.length > 1 }));
  }
  if (organizer) {
    return entries.map((e) => ({
      ...e,
      tied: true,
      winner: e.carId === valid,
    }));
  }
  return entries
    .filter((e) => e.carId === valid)
    .map((e) => ({ ...e, tied: false }));
}
