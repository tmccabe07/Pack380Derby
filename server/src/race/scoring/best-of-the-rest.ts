import { RaceStage } from '../../common/types/race.types';

/** One scored lane of a non-finalist car. */
export interface ScoredLane {
  carId: number;
  raceType: number;
  /** Place in the heat (lower is better). */
  result: number;
}

export interface BestOfTheRestEntry {
  carId: number;
  /** The stage the car finished the event at (never a dead-heat stage). */
  raceType: number;
  /** Weighted total (result × 100) at that stage. */
  totalPlace: number;
}

/**
 * A dead heat only breaks a tie for the stage before it, so a car that lost
 * one finished the event at that earlier stage. Maps each dead-heat stage to
 * the stage it belongs to; other stages map to themselves.
 */
const BASE_STAGE: Record<number, number> = {
  [RaceStage.PRELIM_DEADHEAT]: RaceStage.PRELIMINARY,
  [RaceStage.SEMI_DEADHEAT]: RaceStage.SEMIFINAL,
  [RaceStage.FINAL_DEADHEAT]: RaceStage.FINAL,
};

/**
 * Progression order of the stages. The numeric codes don't follow it (the
 * dead heats are 40 and 50), so never compare the codes themselves.
 */
const STAGE_ORDER: number[] = [
  RaceStage.PRELIMINARY,
  RaceStage.SEMIFINAL,
  RaceStage.FINAL,
];

const isDeadHeat = (raceType: number) => raceType in BASE_STAGE;

const stageIndex = (raceType: number) =>
  STAGE_ORDER.indexOf(BASE_STAGE[raceType] ?? raceType);

/**
 * Picks the best of the rest from the scored lanes of one rank's non-finalist
 * cars: the cars that got furthest, then had the lowest total at that stage.
 *
 * - A car's stage is the furthest one it raced in, counting a dead heat as
 *   the stage it breaks a tie for. Its total counts that stage's heats only.
 * - Cars still tied on stage and total are separated by their dead-heat
 *   total (lower is better), if they raced one.
 * - Cars still tied after that are all returned.
 * - Lanes with an unknown stage are ignored.
 */
export function pickBestOfTheRest(lanes: ScoredLane[]): BestOfTheRestEntry[] {
  const cars = new Map<
    number,
    { stage: number; total: number; deadHeatTotal?: number }
  >();

  const known = lanes.filter((l) => stageIndex(l.raceType) >= 0);

  // Pass 1: furthest stage per car.
  for (const lane of known) {
    const idx = stageIndex(lane.raceType);
    const car = cars.get(lane.carId);
    if (!car || idx > car.stage) {
      cars.set(lane.carId, { stage: idx, total: 0 });
    }
  }

  // Pass 2: totals at that stage, kept apart for the dead heat.
  for (const lane of known) {
    const car = cars.get(lane.carId)!;
    if (stageIndex(lane.raceType) !== car.stage) continue;
    const weighted = lane.result * 100;
    if (isDeadHeat(lane.raceType)) {
      car.deadHeatTotal = (car.deadHeatTotal ?? 0) + weighted;
    } else {
      car.total += weighted;
    }
  }

  const entries = Array.from(cars.entries())
    .map(([carId, c]) => ({ carId, ...c }))
    .sort((a, b) => b.stage - a.stage || a.total - b.total);
  if (entries.length === 0) return [];

  const top = entries.filter(
    (e) => e.stage === entries[0].stage && e.total === entries[0].total,
  );
  const deadHeatTotals = top
    .map((e) => e.deadHeatTotal)
    .filter((t): t is number => t !== undefined);
  const bestDeadHeat = deadHeatTotals.length
    ? Math.min(...deadHeatTotals)
    : undefined;

  return top
    .filter(
      (e) =>
        e.deadHeatTotal === undefined ||
        bestDeadHeat === undefined ||
        e.deadHeatTotal === bestDeadHeat,
    )
    .map((e) => ({
      carId: e.carId,
      raceType: STAGE_ORDER[e.stage],
      totalPlace: e.total,
    }));
}
