import { RACE_TYPE_LABELS, RaceType } from "@/lib/api/races";

/**
 * One place that words races and heats for every screen and the print view (#92).
 * Heat IDs are stored 0-based; people see heat 1, 2, 3. A "round" is the nth
 * race of the same stage and division, counted in creation (id) order
 * (decision 0021).
 */

/** "cub" -> "Cub". Empty when the division is unknown. */
export function divisionLabel(racerType: string | null | undefined): string {
  return racerType ? racerType[0].toUpperCase() + racerType.slice(1) : "";
}

/** Only cubs have a rank and den worth showing next to their name. */
export function isCub(racer: { racerType?: string | null } | null | undefined): boolean {
  return racer?.racerType === "cub";
}

/** Stored 0-based heat ID -> the number people see (1-based). */
export function heatNumber(heatId: number | string): number {
  return Number(heatId) + 1;
}

/** "Heat 3" for stored heat ID 2. */
export function heatLabel(heatId: number | string): string {
  return `Heat ${heatNumber(heatId)}`;
}

export function stageLabel(raceType: number | null | undefined): string {
  if (raceType === null || raceType === undefined) return "";
  return RACE_TYPE_LABELS[raceType as RaceType] ?? `Stage ${raceType}`;
}

interface RaceLike {
  id?: string | number;
  raceType: number;
  racerType?: string | null;
}

/**
 * 1-based round of a race: its position among the races of the same stage and
 * division, oldest first. Null if the race isn't in the list.
 */
export function roundNumber(race: RaceLike, allRaces: RaceLike[]): number | null {
  if (race.id === undefined) return null;
  const same = allRaces
    .filter((r) => r.id !== undefined && r.raceType === race.raceType && (r.racerType ?? "") === (race.racerType ?? ""))
    .map((r) => Number(r.id))
    .sort((a, b) => a - b);
  const idx = same.indexOf(Number(race.id));
  return idx === -1 ? null : idx + 1;
}

/** "Cub Preliminary, Round 2". The round is left off when it isn't known. */
export function raceTitle(race: Pick<RaceLike, "raceType" | "racerType">, round?: number | null): string {
  const base = [divisionLabel(race.racerType), stageLabel(race.raceType)].filter(Boolean).join(" ");
  return round ? `${base}, Round ${round}` : base;
}

/** "Cub Preliminary, Round 2 · Heat 3", for the projector. */
export function heatTitle(race: Pick<RaceLike, "raceType" | "racerType">, heatId: number | string, round?: number | null): string {
  return `${raceTitle(race, round)} · ${heatLabel(heatId)}`;
}
