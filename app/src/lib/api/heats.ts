import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import { logger } from "@/lib/utils/log";

// Define what a Heat looks like
export interface HeatEntry {
  id?: string;
  lane: number;
  carId: string | number;
  result?: number;
  car?: { id?: number | string; carNumber?: number; name?: string; racerId?: number | string; racer?: { id?: number | string; name?: string; pack?: string | null } };
  heatId?: string | number;
}

export interface Heat {
  id?: string;
  entries: HeatEntry[];
  createdAt?: string;
  raceId?: string;
  rank?: string;
}

/**
 * Text for a lane's place. The server stores null for a lane that hasn't been
 * scored yet (#85); show a dash rather than 0 so it isn't mistaken for a result.
 */
export function formatPlace(result: number | null | undefined): string {
  return typeof result === "number" && result > 0 ? String(result) : "—";
}

/** One lane of a heat for display: the lane's entry, or null if it's empty. */
export interface LaneSlot<T> {
  lane: number;
  entry: T | null;
}

/**
 * Lanes of one heat in lane order, with empty lanes filled in. A heat only has
 * rows for lanes with a car (#86); the empty ones are the usable lanes from the
 * competition config that have no row. A car on a lane that's no longer usable
 * (the config changed after the race was generated) is still shown.
 */
export function withEmptyLanes<T extends { lane: number }>(entries: T[], usableLanes: number[]): LaneSlot<T>[] {
  const byLane = new Map(entries.map((entry) => [entry.lane, entry]));
  const lanes = [...new Set([...usableLanes, ...byLane.keys()])].sort((a, b) => a - b);
  return lanes.map((lane) => ({ lane, entry: byLane.get(lane) ?? null }));
}

/**
 * Checks the places typed for one heat, given in the order of its cars. Places
 * run from 1 to the number of cars in the heat, since empty lanes aren't
 * placed. Returns an error message per car, or null where the place is fine.
 */
export function placeErrors(values: Array<number | string | null | undefined>): Array<string | null> {
  const max = values.length;
  const seen = new Set<number>();
  return values.map((value) => {
    const place = Number(value);
    if (!Number.isInteger(place) || place < 1 || place > max) return `Place must be 1-${max}`;
    if (seen.has(place)) return "Duplicate place";
    seen.add(place);
    return null;
  });
}

/**
 * Group flat heat lane list into a record keyed by heatId
 * @param lanes Array of HeatLane objects
 * @returns Record keyed by heatId
 */
export function groupHeatLanes(lanes: HeatEntry[]): Record<string, HeatEntry[]> {
  return lanes.reduce<Record<string, HeatEntry[]>>((acc, lane) => {
    const key = String(lane.heatId ?? "unknown");
    if (!acc[key]) acc[key] = [];
    acc[key].push(lane);
    return acc;
  }, {});
}

/**
 * Fetch all heats for a given raceId
 * @param raceId Race ID
 * @returns Array of Heat objects
 */
export async function fetchHeatsByRace(raceId: string): Promise<Heat[]> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heats`);
  if (!res.ok) throw await errorFromResponse(res, "Failed to fetch heats for race");
  const heats = await res.json();
  logger.debug("heats", `fetchHeatsByRace(${raceId})`, heats);
  return heats;
}

/**
 * Fetch specific heat for a given raceId
 * @param raceId Race ID
 * @returns Array of Heat objects
 */
export async function fetchHeatByRaceHeat(raceId: string, heatId: string): Promise<Heat> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heat/${heatId}`);
  if (!res.ok) throw await errorFromResponse(res, `Failed to fetch heat ${heatId} for race ${raceId}`);
  const heat: Heat = { id: heatId, entries: await res.json() };
  logger.debug("heats", `fetchHeatByRaceHeat(${raceId}, ${heatId})`, heat);
  return heat;
}

/**
 * Fetch all heats.
 * @returns Array of Heat objects
 */
export async function fetchHeats() {
  const res = await fetchPinewoodAPI(`/api/heat-lane`);
  if (!res.ok) {
    throw await errorFromResponse(res, "Failed to fetch heats");
  }
  return res.json();
}

/**
 * Fetch a heat by its ID.
 * @param id - Heat ID
 * @returns Heat object or null if not found
 */
export async function fetchHeatById(id: string): Promise<Heat | null> {
  const res = await fetchPinewoodAPI(`/api/heat-lane/${id}`);
  if (!res.ok) return null;

  const heat = await res.json();
  logger.debug("heats", `fetchHeatById(${id})`, heat);

  return heat;
}


/**
 * Saves the places for every car in one heat with a single request (#88).
 * The server saves all lanes or none, so a failed save never leaves a heat
 * half scored. Throws with the server's message (e.g. a duplicate place).
 * @returns The heat's lanes as stored
 */
export async function saveHeatResults(
  raceId: string | number,
  heatId: string | number,
  entries: Array<Pick<HeatEntry, "id" | "result">>,
): Promise<HeatEntry[]> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heat/${heatId}/results`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      results: entries.map((e) => ({ laneId: Number(e.id), result: Number(e.result) })),
    }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Could not save the heat. Nothing was saved; try again.");
  return res.json();
}

/** A heat within a race, as the server identifies it. */
export interface HeatRef {
  raceId: number;
  heatId: number;
}

/**
 * The next heat to score after this one, in the same stage and division
 * (#88), or null when every other heat there is scored.
 */
export async function fetchNextHeat(raceId: string | number, heatId: string | number): Promise<HeatRef | null> {
  const res = await fetchPinewoodAPI(`/api/race/${raceId}/heat/${heatId}/next`);
  if (!res.ok) throw await errorFromResponse(res, "Could not find the next heat");
  const body: { next: HeatRef | null } = await res.json();
  return body.next;
}

/** One car in the current heat, as the server describes it for displays. */
export interface CurrentHeatLane {
  lane: number;
  carId: number;
  carNumber: number;
  carName: string;
  racerName: string;
  // Only in a multi-pack event (#103).
  pack?: string;
  result: number | null;
}

/** The heat on the track now (#88). */
export interface CurrentHeat extends HeatRef {
  raceName: string;
  raceType: number;
  racerType: string;
  lanes: CurrentHeatLane[];
}

/** The heat on the track now, or null if none has been set. Anyone signed in can read it. */
export async function fetchCurrentHeat(): Promise<CurrentHeat | null> {
  const res = await fetchPinewoodAPI(`/api/competition/current-heat`);
  if (!res.ok) throw await errorFromResponse(res, "Could not get the current heat");
  const body: { current: CurrentHeat | null } = await res.json();
  return body.current;
}

/** Points displays at a heat. Organizer only. */
export async function setCurrentHeat(heat: HeatRef): Promise<CurrentHeat> {
  const res = await fetchPinewoodAPI(`/api/competition/current-heat`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ raceId: heat.raceId, heatId: heat.heatId }),
  });
  if (!res.ok) throw await errorFromResponse(res, "Could not move the current heat");
  const body: { current: CurrentHeat } = await res.json();
  return body.current;
}

/**
 * True when every car in the heat has a place, i.e. the heat has been scored.
 * Unscored lanes come back from the server as null (#85).
 */
export function isHeatScored(entries: Array<Pick<HeatEntry, "result">>): boolean {
  return entries.length > 0 && entries.every((e) => typeof e.result === "number" && e.result > 0);
}

/**
 * Delete a heat by its ID.
 * @param id - Heat ID
 * @returns True if deleted, false otherwise
 */
export async function deleteHeat(id: string): Promise<boolean> {
  const res = await fetchPinewoodAPI(`/api/heat-lane/${id}`, { method: "DELETE" });
  return res.ok;
}
