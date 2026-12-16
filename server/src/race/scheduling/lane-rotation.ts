import { buildBalancedHeats } from './balanced-heats';

/** One car in one heat, on one lane. */
export interface Placement<C> {
  car: C;
  lane: number;
}

/** A round is an ordered list of heats; each heat is the cars running together. */
export type ScheduledRound<C> = Placement<C>[][];

export interface LaneRotationOptions<C> {
  cars: C[];
  /** The lane numbers cars can run on (the usable lanes). */
  lanes: number[];
  /** How many rounds to schedule. */
  rounds: number;
  /**
   * Rounds already run (oldest first), so a late regeneration continues the
   * lane and opponent history instead of starting over.
   */
  history?: ScheduledRound<C>[];
  /** Random source in [0, 1). Injectable so tests are repeatable. */
  random?: () => number;
}

// A car running in the last heat of one round and the first of the next
// gets no rest, which families notice more than meeting an opponent twice.
const BACK_TO_BACK_WEIGHT = 5;
const SWAPS_PER_CAR = 150;
// Costs in the flow are whole numbers; the random tie-breaker stays far below
// one unit of real cost so it only ever chooses between equally good options.
const COST_UNIT = 1000000;
const JITTER = 100;
// Which lane takes the spare car when cars do not divide evenly. Larger than
// any total jitter, far below one real repeat.
const RANK_COST = 20000;

/**
 * Schedules lane-rotation rounds (#98).
 *
 * While rounds <= lanes, every car runs a different lane in every round. Past
 * that a repeat is unavoidable, so repeats are spread as evenly as possible
 * (cost grows with the square of how often a car has used a lane).
 *
 * Each round is built in two steps that keep the lane guarantee separate from
 * the nicer-to-have goals:
 *   1. Choose every car's lane with a min-cost flow, so lane use is fair, and
 *      each lane carries a near-equal number of cars (no more than one per heat).
 *   2. Place the cars of each lane into distinct heats, then swap cars on the
 *      same lane between heats to cut repeat opponents and back-to-back heats.
 *      A swap never changes anyone's lane or any heat's size.
 */
export function scheduleLaneRotation<C>(
  options: LaneRotationOptions<C>,
): ScheduledRound<C>[] {
  const { cars, lanes, rounds } = options;
  const history = options.history ?? [];
  const random = options.random ?? Math.random;
  if (cars.length === 0 || rounds <= 0) return [];
  if (lanes.length === 0) throw new Error('No lanes to schedule');

  const laneUse = new Map<C, number[]>(); // per car, runs per lane index
  const lanesLoad: number[] = lanes.map(() => 0); // cars run per lane overall
  const opponents = new Map<C, Map<C, number>>();
  for (const car of cars) {
    laneUse.set(
      car,
      lanes.map(() => 0),
    );
    opponents.set(car, new Map());
  }
  const lastHeatCars = new Set<C>();

  const record = (round: ScheduledRound<C>, remember: boolean) => {
    round.forEach((heat) => {
      for (const p of heat) {
        const use = laneUse.get(p.car);
        const idx = lanes.indexOf(p.lane);
        if (use && idx >= 0) {
          use[idx]++;
          lanesLoad[idx]++;
        }
        const seen = opponents.get(p.car);
        if (!seen) continue;
        for (const o of heat) {
          if (o.car !== p.car && opponents.has(o.car)) {
            seen.set(o.car, (seen.get(o.car) ?? 0) + 1);
          }
        }
      }
    });
    if (remember) {
      lastHeatCars.clear();
      for (const p of round[round.length - 1] ?? []) lastHeatCars.add(p.car);
    }
  };
  history.forEach((round) => record(round, true));

  const result: ScheduledRound<C>[] = [];
  for (let r = 0; r < rounds; r++) {
    const round = buildRound(
      cars,
      lanes,
      laneUse,
      lanesLoad,
      opponents,
      lastHeatCars,
      random,
    );
    record(round, true);
    result.push(round);
  }
  return result;
}

function buildRound<C>(
  cars: C[],
  lanes: number[],
  laneUse: Map<C, number[]>,
  lanesLoad: number[],
  opponents: Map<C, Map<C, number>>,
  previousLastHeat: Set<C>,
  random: () => number,
): ScheduledRound<C> {
  const heatSizes = buildBalancedHeats(cars, lanes.length).map((h) => h.length);
  const heatCount = heatSizes.length;

  // Step 1: lane for every car. Each lane takes `base` cars for free and the
  // spare cars (when cars don't divide evenly) go to the lanes that have
  // carried the fewest so far, as a soft preference so it never blocks a car
  // from getting a lane it hasn't run.
  const base = Math.floor(cars.length / lanes.length);
  const spare = cars.length % lanes.length > 0 ? 1 : 0;
  const rank = new Array<number>(lanes.length).fill(0);
  lanes
    .map((_, i) => i)
    .sort((x, y) => lanesLoad[x] - lanesLoad[y] || random() - 0.5)
    .forEach((laneIdx, position) => (rank[laneIdx] = position));

  const laneOfCar = assignLanes(
    cars,
    lanes.length,
    base,
    spare,
    rank,
    laneUse,
    random,
  );
  const capacity = lanes.map(
    (_, i) => cars.filter((c) => laneOfCar.get(c) === i).length,
  );

  // Step 2: spread each lane's cars over distinct heats. Handing a lane to the
  // heats with the most room left always fits (Gale-Ryser), because heat sizes
  // and lane loads are each within one of even.
  const room = [...heatSizes];
  const heats: C[][] = heatSizes.map(() => []);
  const heatOf = new Map<C, number>();
  const laneOrder = lanes
    .map((_, i) => i)
    .sort((a, b) => capacity[b] - capacity[a]);
  for (const laneIdx of laneOrder) {
    const carsOnLane = shuffled(
      cars.filter((c) => laneOfCar.get(c) === laneIdx),
      random,
    );
    const targets = heats
      .map((_, h) => h)
      .sort((a, b) => room[b] - room[a] || random() - 0.5)
      .slice(0, carsOnLane.length);
    carsOnLane.forEach((car, i) => {
      heats[targets[i]].push(car);
      heatOf.set(car, targets[i]);
      room[targets[i]]--;
    });
  }

  // Step 3: swap same-lane cars between heats when that helps.
  const cost = (car: C, heat: number, leaving: C | undefined): number => {
    let c = 0;
    const seen = opponents.get(car);
    for (const other of heats[heat]) {
      if (other === car || other === leaving) continue;
      const m = seen?.get(other) ?? 0;
      c += m * m;
    }
    if (heatCount > 1 && heat === 0 && previousLastHeat.has(car)) {
      c += BACK_TO_BACK_WEIGHT;
    }
    return c;
  };
  const carsByLane = lanes.map((_, i) =>
    cars.filter((c) => laneOfCar.get(c) === i),
  );
  const swappable = carsByLane.filter((group) => group.length > 1);
  if (heatCount > 1 && swappable.length > 0) {
    const attempts = SWAPS_PER_CAR * cars.length;
    for (let n = 0; n < attempts; n++) {
      const group = swappable[Math.floor(random() * swappable.length)];
      const a = group[Math.floor(random() * group.length)];
      const b = group[Math.floor(random() * group.length)];
      const x = heatOf.get(a) as number;
      const y = heatOf.get(b) as number;
      if (x === y) continue;
      const before = cost(a, x, b) + cost(b, y, a);
      const after = cost(a, y, b) + cost(b, x, a);
      if (after > before) continue;
      heats[x][heats[x].indexOf(a)] = b;
      heats[y][heats[y].indexOf(b)] = a;
      heatOf.set(a, y);
      heatOf.set(b, x);
    }
  }

  return heats.map((heat) =>
    heat
      .map((car) => ({ car, lane: lanes[laneOfCar.get(car) as number] }))
      .sort((p, q) => p.lane - q.lane),
  );
}

/**
 * Min-cost assignment of cars to lanes; each lane takes `base` cars plus at
 * most one spare.
 * A car's cost for a lane grows with the square of how often it has used it,
 * so unused lanes always win, and when repeats are forced they are shared out.
 */
function assignLanes<C>(
  cars: C[],
  laneCount: number,
  base: number,
  spare: number,
  rank: number[],
  laneUse: Map<C, number[]>,
  random: () => number,
): Map<C, number> {
  // Nodes: 0 = source, 1..n = cars, n+1..n+L = lanes, n+L+1 = sink.
  const n = cars.length;
  const source = 0;
  const sink = n + laneCount + 1;
  const graph = new FlowGraph(sink + 1);

  cars.forEach((car, i) => {
    graph.addEdge(source, 1 + i, 1, 0);
    const use = laneUse.get(car) as number[];
    for (let l = 0; l < laneCount; l++) {
      const cost = use[l] * use[l] * COST_UNIT + Math.floor(random() * JITTER);
      graph.addEdge(1 + i, n + 1 + l, 1, cost);
    }
  });
  for (let l = 0; l < laneCount; l++) {
    graph.addEdge(n + 1 + l, sink, base, 0);
    if (spare) graph.addEdge(n + 1 + l, sink, 1, 1 + rank[l] * RANK_COST);
  }
  graph.minCostFlow(source, sink, n);

  const laneOfCar = new Map<C, number>();
  cars.forEach((car, i) => {
    for (const edge of graph.edgesFrom(1 + i)) {
      if (edge.to > n && edge.to < sink && edge.cap === 0) {
        laneOfCar.set(car, edge.to - n - 1);
      }
    }
  });
  if (laneOfCar.size !== n) {
    throw new Error('Could not assign every car a lane');
  }
  return laneOfCar;
}

interface Edge {
  to: number;
  cap: number;
  cost: number;
  rev: number;
}

/** Small successive-shortest-path min-cost flow; plenty fast for ~100 cars. */
class FlowGraph {
  private edges: Edge[][];

  constructor(size: number) {
    this.edges = Array.from({ length: size }, () => []);
  }

  addEdge(from: number, to: number, cap: number, cost: number): void {
    this.edges[from].push({
      to,
      cap,
      cost,
      rev: this.edges[to].length,
    });
    this.edges[to].push({
      to: from,
      cap: 0,
      cost: -cost,
      rev: this.edges[from].length - 1,
    });
  }

  /** Forward edges out of a node (those added with addEdge, in order). */
  edgesFrom(node: number): Edge[] {
    return this.edges[node].filter((e) => e.cost >= 0 && e.to !== 0);
  }

  minCostFlow(source: number, sink: number, want: number): number {
    let flow = 0;
    const size = this.edges.length;
    while (flow < want) {
      const dist = new Array<number>(size).fill(Infinity);
      const prevNode = new Array<number>(size).fill(-1);
      const prevEdge = new Array<number>(size).fill(-1);
      const queued = new Array<boolean>(size).fill(false);
      dist[source] = 0;
      const queue = [source];
      while (queue.length > 0) {
        const u = queue.shift() as number;
        queued[u] = false;
        this.edges[u].forEach((e, i) => {
          if (e.cap > 0 && dist[u] + e.cost < dist[e.to]) {
            dist[e.to] = dist[u] + e.cost;
            prevNode[e.to] = u;
            prevEdge[e.to] = i;
            if (!queued[e.to]) {
              queued[e.to] = true;
              queue.push(e.to);
            }
          }
        });
      }
      if (dist[sink] === Infinity) break;
      for (let v = sink; v !== source; v = prevNode[v]) {
        const e = this.edges[prevNode[v]][prevEdge[v]];
        e.cap -= 1;
        this.edges[v][e.rev].cap += 1;
      }
      flow += 1;
    }
    return flow;
  }
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
