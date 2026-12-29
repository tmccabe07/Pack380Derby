import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import { RacerType, RankType } from "./racers";
import { logger } from "@/lib/utils/log";

// Race with heats grouped by rankType and heatId
export interface RaceWithRankedHeats extends Race {
  heatsByRank?: Record<RankType, Record<number, HeatLane[]>>;
}


// RaceType enum based on server README
export enum RaceType {
  Initialize = 1,
  Preliminary = 10,
  PreliminaryDeadheat = 40,
  Semifinal = 20,
  SemifinalDeadheat = 50,
  Final = 30,
  // Run-off for cars tied for a place in the final; created by asking for the final again (#87)
  FinalDeadheat = 60,
}

// These are the only types which should be requested.
export const createableRaceTypes = [RaceType.Preliminary, RaceType.Semifinal, RaceType.Final];


export interface Race {
  id?: string;
  numLanes: number;
  raceType: RaceType;
  racerType?: RacerType;
  rank?: RankType;
  groupByRank: boolean;
  createdAt?: string;
}

// Optional mapping of race type enum to friendly labels
export const RACE_TYPE_LABELS: Record<RaceType, string> = {
  [RaceType.Initialize]: "Initialize",
  [RaceType.Preliminary]: "Preliminary",
  [RaceType.PreliminaryDeadheat]: "Preliminary Deadheat",
  [RaceType.Semifinal]: "Semifinal",
  [RaceType.SemifinalDeadheat]: "Semifinal Deadheat",
  [RaceType.Final]: "Final",
  [RaceType.FinalDeadheat]: "Final Run-off",
};

export type LaneMode = "rotation" | "random";

/** laneMode and rounds apply to the preliminary stage only (#98). */
export async function createRace(data: {
  raceType: RaceType;
  racerType: RacerType;
  laneMode?: LaneMode;
  rounds?: number;
}): Promise<Race> {
    const res = await fetchPinewoodAPI(`/api/race`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  if (!res.ok) throw await errorFromResponse(res, "Failed to create race");
  return res.json();
}

/** Rebuilds a division's unscored preliminary rounds, for a late entry (#98). */
export async function regeneratePreliminaryRounds(racerType: RacerType): Promise<Race[]> {
  const res = await fetchPinewoodAPI(`/api/race/regenerate-preliminary`, {
    method: "POST",
    body: JSON.stringify({ racerType }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Failed to regenerate rounds");
  return res.json();
}

export async function fetchRaces(): Promise<Race[]> {
  const res = await fetchPinewoodAPI(`/api/race`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch races");
  const races = await res.json();
  logger.debug("races", "fetchRaces()", races);
  return races
}

export async function fetchRaceById(id: string): Promise<Race | null> {
  const res = await fetchPinewoodAPI(`/api/race/${id}`);
  if (!res.ok) return null;
  return res.json();
}

/**
 * Races in the same division already created from this race's results: the
 * next stage, or a dead heat or run-off for its ties. Changing this race's
 * places afterwards doesn't change who is in them (#88).
 */
export async function fetchLaterRaces(raceId: string | number): Promise<Race[]> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/later-races`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to check for later races");
  return res.json();
}

/**
 * Deletes a race and its heats. The server refuses (409) while a later stage,
 * dead heat or run-off was built from it, and the error says which (#94).
 */
export async function deleteRace(raceId: string | number): Promise<void> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}`, { method: "DELETE" });
  if (!res.ok) throw await errorFromResponse(res, "Failed to delete race");
}

export async function fetchRacesByType(raceType: RaceType): Promise<Race[]> {
  const res = await fetchPinewoodAPI(`/api/race/round/${raceType}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch races for raceType ${raceType}`);
  return res.json();
}

export interface HeatLane {
  id?: string; // heat-lane id if provided by backend
  heatId?: number;
  raceId?: number;
  lane: number;
  carId: number;
  result?: number; // place or time/result
  raceType?: number;
  racerType?: string;
  car?: CarSummary;
  status?: "Upcoming" | "Completed";
}

export interface CarSummary { id: number; carNumber?: number; name?: string; image?: string; racerId?: number; racer?: RacerSummary; }
export interface RacerSummary { id: number; name?: string; rank?: string; pack?: string | null; }

/**
 * Which group a lane's heat belongs to on the race list. Cub races group by den
 * rank. Sibling and adult races group by division: those racers have no den
 * rank, and falling back to "cub" labelled them as Cub heats.
 */
export function heatGroupKey(lane: { racerType?: string | null; car?: { racer?: { rank?: string | null } } }): string {
  if (lane.racerType === "sibling" || lane.racerType === "adult") return lane.racerType;
  return lane.car?.racer?.rank || "cub";
}

export async function fetchHeatsForRace(raceId: number): Promise<Record<RankType, Record<number, HeatLane[]>>> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heats`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch heats for race ${raceId}`);
  const heatLanes: HeatLane[] = await res.json();

  // Group by rankType, then by heatId
  // Explicitly initialize all RankType keys to ensure type safety
  const initialAcc: Record<RankType, Record<number, HeatLane[]>> = {
    [RankType.Lion]: {},
    [RankType.Tiger]: {},
    [RankType.Wolf]: {},
    [RankType.Bear]: {},
    [RankType.Webelos]: {},
    [RankType.Cub]: {},
    [RankType.AOL]: {},
    [RankType.Adult]: {},
    [RankType.Sibling]: {},
  };

  // Helper to compute status for a heat
  function computeStatus(lanes: HeatLane[]): "Upcoming" | "Completed" {
    return lanes.length > 0 && lanes.every(l => typeof l.result === "number" && l.result > 0)
      ? "Completed"
      : "Upcoming";
  }

  const hl = heatLanes.reduce<Record<RankType, Record<number, HeatLane[]>>>((acc, lane) => {
    const rank = heatGroupKey(lane) as RankType;
    if (!acc[rank]) acc[rank] = {};
    if (lane.heatId !== undefined) {
      if (!acc[rank][lane.heatId]) acc[rank][lane.heatId] = [];
      acc[rank][lane.heatId].push(lane);
    }
    return acc;
  }, initialAcc);

  // Add status to each heat group
  Object.entries(hl).forEach(([, heatsById]) => {
    Object.entries(heatsById).forEach(([, lanes]) => {
      const status = computeStatus(lanes);
      lanes.forEach(lane => {
        lane.status = status;
      });
    });
  });

  logger.debug("races", "Grouped heat lanes by rank and heatId with status", hl);
  return hl;
}

/** Every lane of every heat in a race, in heat then lane order. */
export async function fetchRaceLanes(raceId: number): Promise<HeatLane[]> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heats`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch heats for race ${raceId}`);
  return res.json();
}

export async function fetchHeatLanes(raceId: number, heatId: number): Promise<HeatLane[]> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heat/${heatId}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch heat lanes for heat ${heatId} race ${raceId}`);
  return res.json();
}

// Fetch leaderboard results by raceType and rankType
export interface RaceResult {
  carId: number;
  carNumber?: number;
  carName?: string;
  racerId?: number;
  racerName?: string;
  racerType?: string;
  den?: string | null;
  // Multi-pack events send this instead of the den (#103).
  pack?: string | null;
  racerRank?: string | null;
  rank: RankType;
  raceType: RaceType;
  weightedTotal: number; // e.g., place or time
  // Final only: place after run-offs; cars still tied share a place (#87)
  place?: number;
  // Set for a single stage, to show standings as provisional (#89).
  heatsRun?: number;
  heatsScheduled?: number;
  stageHeatsRun?: number;
  stageHeatsTotal?: number;
}

/** Whether a car still has heats to run, so it can't be given a place yet (#89). */
export function isIncomplete(r: Pick<RaceResult, "heatsRun" | "heatsScheduled">): boolean {
  return (r.heatsRun ?? 0) < (r.heatsScheduled ?? 0);
}

export async function fetchResults(
  raceType: RaceType,
  rank?: RankType,
  racerType?: RacerType
): Promise<RaceResult[]> {
  const filters = [raceType, rank, racerType].filter(Boolean).join(",");
  const res = await fetchPinewoodAPI(`/api/results?include=${filters}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch results for raceType ${raceType} and racerType ${racerType}`);
  return res.json();
}

export async function fetchResultsByRank(
  raceType: RaceType,
  rank: RankType
): Promise<RaceResult[]> {
    const res = await fetchPinewoodAPI(`/api/results?include=${raceType},${rank}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch results for raceType ${raceType} and rank ${rank}`);
  return res.json();
}

export async function fetchResultsByRacerType(
  raceType: RaceType,
  racerType: RacerType
): Promise<RaceResult[]> {
    const res = await fetchPinewoodAPI(`/api/results?include=${raceType},${racerType}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch results for raceType ${raceType} and racerType ${racerType}`);
  return res.json();
}
// Where a division's final stands (#87). See FinalStatusResponseDto on the server.
export type FinalNextStep = "no-final" | "score-final" | "score-runoff" | "create-runoff" | "done";

export interface FinalTie {
  fromPlace: number;
  toPlace: number;
  cars: { carId: number; carNumber: number; carName: string; racerName: string | null }[];
}

export interface RunoffHeatPlaces {
  raceId: number;
  heatId: number; // 0-based
  fromPlace: number;
  toPlace: number;
}

export interface FinalStatus {
  nextStep: FinalNextStep;
  ties: FinalTie[];
  runoffHeats: RunoffHeatPlaces[];
}

export async function fetchFinalStatus(racerType: RacerType): Promise<FinalStatus> {
  const res = await fetchPinewoodAPI(`/api/race/final-status/${racerType}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch final status for ${racerType}`);
  return res.json();
}

/** "places 1–2" for a run-off between two cars tied for 1st. */
export function placesLabel(fromPlace: number, toPlace: number): string {
  return fromPlace === toPlace ? `place ${fromPlace}` : `places ${fromPlace}–${toPlace}`;
}

/** Labels for a run-off race's heats, keyed by heat ID: "Run-off for places 1–2". */
export function runoffHeatLabels(raceId: number, heats: RunoffHeatPlaces[]): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const h of heats) {
    if (h.raceId === raceId) labels[String(h.heatId)] = `Run-off for ${placesLabel(h.fromPlace, h.toPlace)}`;
  }
  return labels;
}

export interface RunoffHeatResults {
  raceId: number;
  heatId: number;
  label: string; // e.g. "Run-off for places 1–2"
  lanes: HeatLane[]; // best place first; unscored lanes last
}

/**
 * Groups run-off lanes by heat, oldest run-off first, labelled with the places
 * each heat decides, for the run-off leaderboard (#87).
 */
export function groupRunoffResults(lanes: HeatLane[], runoffHeats: RunoffHeatPlaces[]): RunoffHeatResults[] {
  const groups = new Map<string, RunoffHeatResults>();
  for (const lane of lanes) {
    const raceId = Number(lane.raceId);
    const heatId = Number(lane.heatId);
    const key = `${raceId}:${heatId}`;
    let group = groups.get(key);
    if (!group) {
      const places = runoffHeats.find(h => h.raceId === raceId && h.heatId === heatId);
      group = {
        raceId,
        heatId,
        label: places ? `Run-off for ${placesLabel(places.fromPlace, places.toPlace)}` : `Run-off heat ${heatId + 1}`,
        lanes: [],
      };
      groups.set(key, group);
    }
    group.lanes.push(lane);
  }
  const place = (l: HeatLane) => (l.result && l.result > 0 ? l.result : Infinity);
  return [...groups.values()]
    .map(g => ({ ...g, lanes: [...g.lanes].sort((a, b) => place(a) - place(b)) }))
    .sort((a, b) => a.raceId - b.raceId || a.heatId - b.heatId);
}
