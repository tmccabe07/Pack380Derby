import { RaceResult } from '../../common/types/race.types';

/** Totals per car for one run-off race. */
export interface RunoffRace {
  raceId: number;
  results: RaceResult[];
}

/**
 * Compares two finalists: lower final total first; if equal, the run-offs
 * both cars raced in, oldest first, decide. Returns 0 if they're still tied.
 *
 * Tied cars always race the same run-off together, so the first run-off that
 * contains both is the one that was held to separate them. A later run-off
 * is only reached if that one tied too.
 */
function compareFinalists(
  a: number,
  b: number,
  finalTotals: Map<number, number>,
  runoffs: Array<Map<number, number>>,
): number {
  const diff = (finalTotals.get(a) ?? 0) - (finalTotals.get(b) ?? 0);
  if (diff !== 0) return diff;
  for (const totals of runoffs) {
    const ta = totals.get(a);
    const tb = totals.get(b);
    if (ta === undefined || tb === undefined) continue;
    if (ta !== tb) return ta - tb;
  }
  return 0;
}

/**
 * Orders the final into places. Each entry is the group of car IDs sharing
 * that place; a group with more than one car is a tie no run-off has broken
 * yet. Places count cars, as in sports: two cars tied for 3rd are both 3rd
 * and the next car is 5th.
 */
export function orderFinalStandings(
  finalResults: RaceResult[],
  runoffs: RunoffRace[],
): Array<{ place: number; carIds: number[] }> {
  const finalTotals = new Map(finalResults.map((r) => [r.carId, r.totalScore]));
  const runoffTotals = [...runoffs]
    .sort((a, b) => a.raceId - b.raceId)
    .map((r) => new Map(r.results.map((x) => [x.carId, x.totalScore])));
  const cmp = (a: number, b: number) =>
    compareFinalists(a, b, finalTotals, runoffTotals);

  const sorted = finalResults.map((r) => r.carId).sort(cmp);

  const standings: Array<{ place: number; carIds: number[] }> = [];
  sorted.forEach((carId, index) => {
    const last = standings[standings.length - 1];
    if (last && cmp(last.carIds[0], carId) === 0) {
      last.carIds.push(carId);
    } else {
      standings.push({ place: index + 1, carIds: [carId] });
    }
  });
  return standings;
}

/**
 * Adds up run-off lanes into totals per car for each run-off race. Unscored
 * lanes are skipped, so a car with no run-off result yet stays tied.
 */
export function groupRunoffLanes(
  lanes: Array<{ raceId: number; carId: number | null; result: number | null }>,
): RunoffRace[] {
  const byRace = new Map<number, Map<number, number>>();
  for (const lane of lanes) {
    if (lane.carId === null || lane.result === null) continue;
    const totals = byRace.get(lane.raceId) ?? new Map<number, number>();
    totals.set(lane.carId, (totals.get(lane.carId) ?? 0) + lane.result);
    byRace.set(lane.raceId, totals);
  }
  return [...byRace.entries()].map(([raceId, totals]) => ({
    raceId,
    results: [...totals.entries()].map(([carId, totalScore]) => ({
      carId,
      totalScore,
    })),
  }));
}

/** The places a run-off heat decides, e.g. places 1-2 for a tie for 1st. */
export interface RunoffHeatPlaces {
  raceId: number;
  heatId: number;
  fromPlace: number;
  toPlace: number;
}

/**
 * Which places each run-off heat decides. A heat's cars were tied for a
 * shared place when its run-off was created, so the places come from the
 * standings using only the run-offs before it: two cars tied for 3rd race for
 * places 3-4. `runoffLanes` must include unscored lanes, so a heat that hasn't
 * been raced yet still gets its label.
 */
export function runoffHeatPlaces(
  finalResults: RaceResult[],
  runoffs: RunoffRace[],
  runoffLanes: Array<{ raceId: number; heatId: number; carId: number | null }>,
): RunoffHeatPlaces[] {
  const heats = new Map<string, RunoffHeatPlaces>();
  const standingsBefore = new Map<number, Map<number, [number, number]>>();

  for (const lane of runoffLanes) {
    if (lane.carId === null) continue;
    const key = `${lane.raceId}:${lane.heatId}`;
    if (heats.has(key)) continue;

    let placesByCar = standingsBefore.get(lane.raceId);
    if (!placesByCar) {
      placesByCar = new Map();
      const earlier = runoffs.filter((r) => r.raceId < lane.raceId);
      for (const { place, carIds } of orderFinalStandings(
        finalResults,
        earlier,
      )) {
        for (const carId of carIds) {
          placesByCar.set(carId, [place, place + carIds.length - 1]);
        }
      }
      standingsBefore.set(lane.raceId, placesByCar);
    }

    const places = placesByCar.get(lane.carId);
    if (!places) continue;
    heats.set(key, {
      raceId: lane.raceId,
      heatId: lane.heatId,
      fromPlace: places[0],
      toPlace: places[1],
    });
  }

  return [...heats.values()].sort(
    (a, b) => a.raceId - b.raceId || a.heatId - b.heatId,
  );
}

/** Groups of cars in the final still tied for a place; each needs a run-off. */
export function findUnbrokenTies(
  finalResults: RaceResult[],
  runoffs: RunoffRace[],
): number[][] {
  return orderFinalStandings(finalResults, runoffs)
    .filter((s) => s.carIds.length > 1)
    .map((s) => s.carIds);
}
