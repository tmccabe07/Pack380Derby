import { packLabel } from "../utils/packs";
import type { CurrentHeat } from "@/lib/api/heats";
import { isIncomplete, type HeatLane, type RaceResult } from "@/lib/api/races";
import { divisionLabel, heatLabel, stageLabel } from "@/lib/utils/race-labels";

/**
 * Pure helpers for the "Now racing" projector display (#90). The display
 * follows the server's current-heat pointer (#88); these decide what it
 * shows, so they can be unit tested without a browser.
 */

/** One car in a heat on the display. */
export interface DisplayLane {
  lane: number;
  carId: number;
  // The number on the car, which is what people read off the screen (#93).
  carNumber: number;
  carName: string;
  racerName: string;
  // Only in a multi-pack event (#103).
  pack?: string;
  // Place once the heat is scored, otherwise null.
  result: number | null;
}

export interface DisplayHeat {
  raceId: number;
  heatId: number;
  raceType: number;
  racerType: string;
  lanes: DisplayLane[];
}

/** How long a just-saved heat's places fill the big tiles before the next heat shows. */
export const FLASH_MS = 6000;

/** "Timmy Johnson" -> "Timmy J.". A single name is shown as is. */
export function shortName(fullName: string | null | undefined): string {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  const first = parts.slice(0, -1).join(" ");
  return `${first} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** The racer line on a display: "Timmy J.", with the pack in a multi-pack event. */
export function racerLine(fullName: string | null | undefined, pack?: string | null): string {
  return [shortName(fullName), packLabel(pack)].filter(Boolean).join(" · ");
}

/** 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th"... */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

export function sameHeat(a: { raceId: number; heatId: number } | null | undefined, b: { raceId: number; heatId: number } | null | undefined): boolean {
  return !!a && !!b && a.raceId === b.raceId && a.heatId === b.heatId;
}

/** Every car in the heat has a place. */
export function isScored(heat: DisplayHeat | null | undefined): boolean {
  return !!heat && heat.lanes.length > 0 && heat.lanes.every((l) => typeof l.result === "number" && l.result > 0);
}

/** "Cub Preliminary · Heat 3". Heat IDs are stored 0-based. */
export function heatTitle(heat: Pick<DisplayHeat, "raceType" | "racerType" | "heatId">): string {
  return `${divisionLabel(heat.racerType)} ${stageLabel(heat.raceType)} · ${heatLabel(heat.heatId)}`.trim();
}

/** The server's current heat, in the display's shape. */
export function fromCurrentHeat(current: CurrentHeat): DisplayHeat {
  return {
    raceId: current.raceId,
    heatId: current.heatId,
    raceType: current.raceType,
    racerType: current.racerType,
    lanes: current.lanes.map((l) => ({ ...l, racerName: l.racerName ?? "" })),
  };
}

/** A heat's lanes from GET /api/race/:raceId/heat/:heatId, in the display's shape. */
export function fromHeatLanes(lanes: HeatLane[]): DisplayHeat | null {
  if (lanes.length === 0) return null;
  const first = lanes[0];
  return {
    raceId: Number(first.raceId),
    heatId: Number(first.heatId),
    raceType: Number(first.raceType),
    racerType: first.racerType ?? "",
    lanes: [...lanes]
      .sort((a, b) => a.lane - b.lane)
      .map((l) => ({
        lane: l.lane,
        carId: l.carId,
        carNumber: l.car?.carNumber ?? l.carId,
        carName: l.car?.name ?? "",
        racerName: l.car?.racer?.name ?? "",
        ...(l.car?.racer?.pack && { pack: l.car.racer.pack }),
        result: typeof l.result === "number" && l.result > 0 ? l.result : null,
      })),
  };
}

/**
 * The latest fully scored heat before `heatId` in a race, from all of the
 * race's lanes. Fills the "Last heat" strip when the display opens partway
 * through a race, before it has seen a save. Null if there isn't one.
 */
export function latestScoredHeatBefore(raceLanes: HeatLane[], heatId: number): DisplayHeat | null {
  const byHeat = new Map<number, HeatLane[]>();
  for (const lane of raceLanes) {
    const id = Number(lane.heatId);
    if (id < heatId) byHeat.set(id, [...(byHeat.get(id) ?? []), lane]);
  }
  const ids = [...byHeat.keys()].sort((a, b) => b - a);
  for (const id of ids) {
    const heat = fromHeatLanes(byHeat.get(id)!);
    if (isScored(heat)) return heat;
  }
  return null;
}

/** A heat's cars in finishing order, for the "Last heat" strip. */
export function inFinishingOrder(heat: DisplayHeat): DisplayLane[] {
  return [...heat.lanes].sort((a, b) => (a.result ?? Infinity) - (b.result ?? Infinity));
}

export type DisplayMode = "waiting" | "flash" | "racing" | "between-rounds";

/**
 * What the big area of the display shows:
 * - waiting: no current heat has been set yet;
 * - flash: a heat was just saved and its places show for a few seconds;
 * - between-rounds: the current heat is scored and the round has no heat left;
 * - racing: the current heat's cars (with places once it's scored).
 */
export function displayMode(input: {
  current: DisplayHeat | null;
  flashing: boolean;
  hasNext: boolean | undefined;
}): DisplayMode {
  if (input.flashing) return "flash";
  if (!input.current) return "waiting";
  if (isScored(input.current) && input.hasNext === false) return "between-rounds";
  return "racing";
}

export interface StandingRow {
  place: number;
  carId: number;
  carNumber: number | null;
  carName: string;
  racerName: string;
}

/**
 * Standings for the between-rounds screen, best first. Uses the server's
 * place where it sends one (the final, #87); otherwise cars with the same
 * total share a place and the next place skips (1, 2, 2, 4). Cars with
 * heats still to run are left off, as they have no place yet (#89).
 */
export function standingsRows(
  results: RaceResult[],
  cars: Map<number, { carNumber: number; name: string; racerName: string }>,
  limit = 10,
): StandingRow[] {
  const complete = results.filter((r) => !isIncomplete(r));
  const sorted = complete.some((r) => typeof r.place === "number")
    ? complete
    : [...complete].sort((a, b) => a.weightedTotal - b.weightedTotal);
  return sorted.slice(0, limit).map((r) => {
    const place =
      typeof r.place === "number"
        ? r.place
        : 1 + sorted.filter((o) => o.weightedTotal < r.weightedTotal).length;
    const car = cars.get(Number(r.carId));
    return {
      place,
      carId: Number(r.carId),
      carNumber: car?.carNumber ?? r.carNumber ?? null,
      carName: car?.name ?? r.carName ?? "",
      racerName: racerLine(car?.racerName ?? r.racerName, r.pack),
    };
  });
}

/** A between-rounds slide that isn't a car photo. */
export type InfoSlide = "standings" | "dens" | "ranks" | "waiting";

/**
 * Between rounds the display rotates: the info slides (standings, then den and
 * rank standings), then three car photos, then round again. Returns what slide
 * `index` shows: an info slide or the index of the car photo to show.
 */
export function betweenRoundsSlide(index: number, photoCount: number, info: InfoSlide[] = ["standings"]): InfoSlide | number {
  if (photoCount === 0) return info.length ? info[index % info.length] : "waiting";
  if (info.length === 0) return index % photoCount;
  const length = info.length + 3;
  const position = index % length;
  if (position < info.length) return info[position];
  const photosBefore = Math.floor(index / length) * 3 + position - info.length;
  return photosBefore % photoCount;
}
