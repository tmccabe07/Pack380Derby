import { RaceStage } from '../../common/types/race.types';

/** The parts of a heat lane needed to tell whether its heat is scored. */
export interface LaneScore {
  raceId: number;
  heatId: number;
  result: number | null;
}

export interface HeatRef {
  raceId: number;
  heatId: number;
}

/** Stage names as organizers see them, for error messages. */
const STAGE_LABELS: Record<number, string> = {
  [RaceStage.PRELIMINARY]: 'preliminary',
  [RaceStage.SEMIFINAL]: 'semifinal',
  [RaceStage.FINAL]: 'final',
  [RaceStage.PRELIM_DEADHEAT]: 'preliminary dead heat',
  [RaceStage.SEMI_DEADHEAT]: 'semifinal dead heat',
};

export function stageLabel(stage: number): string {
  return STAGE_LABELS[stage] ?? `stage ${stage}`;
}

/**
 * Heats with at least one lane that has no result yet (`null`), each listed
 * once, ordered by race then heat. Callers leave out blank filler cars, which
 * are never scored.
 */
export function findIncompleteHeats(lanes: LaneScore[]): HeatRef[] {
  const seen = new Map<string, HeatRef>();
  for (const lane of lanes) {
    if (lane.result !== null) continue;
    const key = `${lane.raceId}:${lane.heatId}`;
    if (!seen.has(key)) {
      seen.set(key, { raceId: lane.raceId, heatId: lane.heatId });
    }
  }
  return [...seen.values()].sort(
    (a, b) => a.raceId - b.raceId || a.heatId - b.heatId,
  );
}

/**
 * Error message for advancing out of a stage that isn't fully scored, e.g.
 * "Cannot create the semifinal. Heats not fully scored: preliminary race 12
 * heats 2, 5. Enter a place for every lane first."
 *
 * Heat numbers are 1-based to match the app (heatId is stored 0-based).
 */
export function describeIncompleteHeats(
  targetStage: number,
  incomplete: Array<{ stage: number; heats: HeatRef[] }>,
): string {
  const parts: string[] = [];
  for (const { stage, heats } of incomplete) {
    const byRace = new Map<number, number[]>();
    for (const h of heats) {
      const list = byRace.get(h.raceId) ?? [];
      list.push(h.heatId + 1);
      byRace.set(h.raceId, list);
    }
    for (const [raceId, heatNumbers] of byRace) {
      const noun = heatNumbers.length === 1 ? 'heat' : 'heats';
      parts.push(
        `${stageLabel(stage)} race ${raceId} ${noun} ${heatNumbers.join(', ')}`,
      );
    }
  }
  return (
    `Cannot create the ${stageLabel(targetStage)}. Heats not fully scored: ` +
    `${parts.join('; ')}. Enter a place for every lane first.`
  );
}
