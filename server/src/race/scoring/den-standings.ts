import { RaceStage } from '../../common/types/race.types';
import { CUB_RANKS } from '../../publication/publication.logic';
import { groupRunoffLanes, orderFinalStandings } from './final-standings';

/** One scored lane of a cub's car. */
export interface TeamLane {
  carId: number;
  raceId: number;
  raceType: number;
  /** Place in the heat (lower is better). */
  result: number;
  den: string | null;
  rank: string | null;
}

/** Which later rounds count. Only published ones may (#108). */
export interface IncludedRounds {
  semifinal: boolean;
  final: boolean;
}

export interface TeamStanding {
  key: string;
  name: string;
  place: number;
  /** Average pack position of the team's racers, lower is better. */
  score: number;
  /** Racers who have raced; only they are scored. */
  racers: number;
  /** Cubs on the team with a registered car, raced or not. */
  registered: number;
  /** The ranks of those cubs, e.g. "Wolf". */
  rank: string;
}

/** A cub with a registered car. */
export interface TeamMember {
  carId: number;
  den: string | null;
  rank: string | null;
}

export interface TeamStandings {
  dens: TeamStanding[];
  ranks: TeamStanding[];
}

interface CarLanes {
  carId: number;
  den: string | null;
  rank: string | null;
  lanes: TeamLane[];
}

const sum = (lanes: TeamLane[]) => lanes.reduce((t, l) => t + l.result, 0);

/** Compares a/b with c/d without rounding error. */
const compareRatios = (a: number, b: number, c: number, d: number) =>
  a * d - c * b;

/** Numbers items in order, tied items sharing a place (1, 2, 2, 4). */
function assignPlaces<T>(
  items: T[],
  compare: (a: T, b: T) => number,
): Array<{ item: T; place: number }> {
  const sorted = [...items].sort(compare);
  let place = 1;
  return sorted.map((item, i) => {
    if (i > 0 && compare(sorted[i - 1], item) !== 0) place = i + 1;
    return { item, place };
  });
}

/**
 * Every cub car's position in the pack: finalists first (run-offs applied),
 * then the other semifinalists, then everyone else by average preliminary
 * place. Rounds not included are ignored altogether.
 */
export function packPositions(
  lanes: TeamLane[],
  include: IncludedRounds,
): Map<number, number> {
  const inStage = (stage: RaceStage) =>
    lanes.filter((l) => l.raceType === Number(stage));
  const finalLanes = include.final ? inStage(RaceStage.FINAL) : [];
  const semiLanes = include.semifinal ? inStage(RaceStage.SEMIFINAL) : [];
  const prelimLanes = inStage(RaceStage.PRELIMINARY);
  const positions = new Map<number, number>();

  // Finalists
  const finalTotals = new Map<number, number>();
  for (const l of finalLanes) {
    finalTotals.set(l.carId, (finalTotals.get(l.carId) ?? 0) + l.result);
  }
  const runoffs = include.final
    ? groupRunoffLanes(inStage(RaceStage.FINAL_DEADHEAT))
    : [];
  for (const { place, carIds } of orderFinalStandings(
    [...finalTotals].map(([carId, totalScore]) => ({ carId, totalScore })),
    runoffs,
  )) {
    for (const carId of carIds) positions.set(carId, place);
  }

  // Everyone else, a stage at a time, numbered after the cars ahead of them.
  const addGroup = <T extends { carId: number }>(
    cars: T[],
    compare: (a: T, b: T) => number,
  ) => {
    const ahead = positions.size;
    for (const { item, place } of assignPlaces(cars, compare)) {
      positions.set(item.carId, ahead + place);
    }
  };
  const remaining = (stageLanes: TeamLane[]) =>
    [...new Set(stageLanes.map((l) => l.carId))]
      .filter((carId) => !positions.has(carId))
      .map((carId) => ({
        carId,
        lanes: stageLanes.filter((l) => l.carId === carId),
      }));

  const semiDeadHeats = inStage(RaceStage.SEMI_DEADHEAT);
  const deadHeat = (carId: number) =>
    semiDeadHeats.filter((l) => l.carId === carId);
  addGroup(remaining(semiLanes), (a, b) => {
    const diff = sum(a.lanes) - sum(b.lanes);
    if (diff !== 0) return diff;
    const [da, db] = [deadHeat(a.carId), deadHeat(b.carId)];
    return da.length && db.length ? sum(da) - sum(db) : 0;
  });

  // Averages, so a late entry with fewer runs is compared fairly.
  addGroup(remaining(prelimLanes), (a, b) =>
    compareRatios(sum(a.lanes), a.lanes.length, sum(b.lanes), b.lanes.length),
  );
  return positions;
}

/**
 * "Den 5", "den #5" and "5" are the same den. Named dens match ignoring case.
 */
export function parseDen(
  den: string | null,
): { key: string; name: string } | null {
  const text = (den ?? '').trim();
  const number = /^(?:den)?\s*#?\s*(\d+)$/i.exec(text)?.[1];
  if (number !== undefined) {
    const n = Number(number);
    return { key: String(n), name: `Den ${n}` };
  }
  if (!text || /^n\/?a$/i.test(text)) return null;
  return { key: text.toLowerCase(), name: text };
}

function parseRank(rank: string | null): { key: string; name: string } | null {
  const key = (rank ?? '').trim().toLowerCase();
  if (!(CUB_RANKS as readonly string[]).includes(key)) return null;
  const name = key === 'aol' ? 'AOL' : key[0].toUpperCase() + key.slice(1);
  return { key, name };
}

function teamStandings(
  cars: CarLanes[],
  roster: TeamMember[],
  positions: Map<number, number>,
  teamOf: (car: TeamMember) => { key: string; name: string } | null,
): TeamStanding[] {
  const teams = new Map<
    string,
    { key: string; name: string; total: number; racers: number }
  >();
  for (const car of cars) {
    const team = teamOf(car);
    const position = positions.get(car.carId);
    if (!team || position === undefined) continue;
    const entry = teams.get(team.key) ?? { ...team, total: 0, racers: 0 };
    entry.total += position;
    entry.racers += 1;
    teams.set(team.key, entry);
  }
  const ordered = [...teams.values()].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
  return assignPlaces(ordered, (a, b) =>
    compareRatios(a.total, a.racers, b.total, b.racers),
  ).map(({ item, place }) => {
    const members = roster.filter((m) => teamOf(m)?.key === item.key);
    const ranks = new Set(members.map((m) => parseRank(m.rank)?.key));
    return {
      key: item.key,
      name: item.name,
      place,
      score: Math.round((item.total / item.racers) * 10) / 10,
      racers: item.racers,
      registered: members.length,
      rank: CUB_RANKS.filter((r) => ranks.has(r))
        .map((r) => parseRank(r)!.name)
        .join(', '),
    };
  });
}

/**
 * Den and rank standings (#108): the average pack position of each team's
 * racers. Every team with a racer is listed, however small.
 */
export function computeTeamStandings(
  lanes: TeamLane[],
  include: IncludedRounds,
  roster: TeamMember[],
): TeamStandings {
  const positions = packPositions(lanes, include);
  const cars = new Map<number, CarLanes>();
  for (const lane of lanes) {
    const car = cars.get(lane.carId) ?? {
      carId: lane.carId,
      den: lane.den,
      rank: lane.rank,
      lanes: [],
    };
    car.lanes.push(lane);
    cars.set(lane.carId, car);
  }
  const all = [...cars.values()];
  return {
    dens: teamStandings(all, roster, positions, (c) => parseDen(c.den)),
    ranks: teamStandings(all, roster, positions, (c) => parseRank(c.rank)),
  };
}
