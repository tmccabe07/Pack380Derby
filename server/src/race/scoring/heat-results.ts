import { HeatRef } from './incomplete-heats';

/** One lane's place as sent by the scorer. */
export interface SubmittedResult {
  laneId: number;
  result: number;
}

/**
 * Checks the places submitted for a whole heat (#88). Every lane of the heat
 * must get exactly one place, places run from 1 to the number of cars in the
 * heat (empty lanes have no row, #86), and no two cars share a place.
 *
 * Returns a message for the scorer, or null if the results can be saved.
 */
export function checkHeatResults(
  heatLaneIds: number[],
  submitted: SubmittedResult[],
): string | null {
  const expected = new Set(heatLaneIds);
  const given = new Set<number>();
  for (const { laneId } of submitted) {
    if (!expected.has(laneId)) {
      return `Lane ${laneId} is not part of this heat.`;
    }
    if (given.has(laneId)) {
      return `Lane ${laneId} was sent more than once.`;
    }
    given.add(laneId);
  }
  if (given.size !== expected.size) {
    return 'Enter a place for every car in the heat.';
  }

  const max = expected.size;
  const places = new Set<number>();
  for (const { result } of submitted) {
    if (!Number.isInteger(result) || result < 1 || result > max) {
      return `Places must be from 1 to ${max}.`;
    }
    if (places.has(result)) {
      return `Two cars can't both be in place ${result}.`;
    }
    places.add(result);
  }
  return null;
}

/**
 * The heat to score after `current`: the first unscored heat that comes after
 * it in race-then-heat order, or else the first unscored heat before it (one
 * that was skipped). `unscored` must be sorted, as findIncompleteHeats returns
 * it. Returns null when there's nothing else left to score.
 */
export function nextUnscoredHeat(
  unscored: HeatRef[],
  current: HeatRef,
): HeatRef | null {
  const isCurrent = (h: HeatRef) =>
    h.raceId === current.raceId && h.heatId === current.heatId;
  const after = unscored.find(
    (h) =>
      h.raceId > current.raceId ||
      (h.raceId === current.raceId && h.heatId > current.heatId),
  );
  return after ?? unscored.find((h) => !isCurrent(h)) ?? null;
}
