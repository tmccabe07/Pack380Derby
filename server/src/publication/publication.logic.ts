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
