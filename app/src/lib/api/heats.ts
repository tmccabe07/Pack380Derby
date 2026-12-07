import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";
import { logger } from "@/lib/utils/log";

// Define what a Heat looks like
export interface HeatEntry {
  id?: string;
  lane: number;
  carId: string | number;
  result?: number;
  car?: { id?: number | string; name?: string; racerId?: number | string; racer?: { id?: number | string; name?: string } };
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
 * Update heat entries by ID.
 * @param id - Heat ID
 * @param entries - Array of HeatEntry objects to update
 * @returns Array of updated Heat objects
 */
export async function updateHeat(id: string, entries: HeatEntry[]): Promise<Heat[]> {
  const results: Heat[] = [];
  for (const entry of entries) {
    // Only send updatable fields (e.g., result and any additional fields in HeatEntry)
    const { result } = entry;
    const res = await fetchPinewoodAPI(`/api/heat-lane/${entry.id}/${result}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) {
      throw await errorFromResponse(res, "Failed to update heat entry");
    }
    results.push(await res.json());
  }
  return results;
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
