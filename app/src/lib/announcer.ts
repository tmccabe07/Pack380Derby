import { RaceResult } from "./api/races";
import { ResultItem } from "./api/results";
import { CategoryResult } from "./api/voting";
import { packLabel } from "./utils/packs";

/**
 * Turns the same API data the results pages use into the lines of the
 * announcer sheet (#97), so the sheet can't name anyone the screens don't.
 */

export interface AnnouncedCar {
  carName: string;
  racerName: string;
  // Only in a multi-pack event (#103).
  pack?: string | null;
}

/** "Car (Racer)", with the pack after the name in a multi-pack event. */
export function announcedName({ carName, racerName, pack }: AnnouncedCar): string {
  const who = [racerName, packLabel(pack)].filter(Boolean).join(", ");
  return who ? `${carName} (${who})` : carName;
}

export interface FinalPlaceLine extends AnnouncedCar {
  place: number;
  // Cars still tied after run-offs share a place; the announcer must not read this out yet.
  tied: boolean;
}

/** A division's final, in the order the server returned (run-offs already applied). */
export function finalPlaceLines(results: RaceResult[]): FinalPlaceLine[] {
  const placeOf = (r: RaceResult, idx: number) => r.place ?? idx + 1;
  return results.map((r, idx) => ({
    place: placeOf(r, idx),
    carName: r.carName ?? String(r.carNumber ?? r.carId),
    racerName: r.racerName ?? "",
    ...(r.pack && { pack: r.pack }),
    tied: results.some((o, j) => j !== idx && placeOf(o, j) === placeOf(r, idx)),
  }));
}

export type AwardStatus =
  | { kind: "winner"; car: AnnouncedCar }
  // More than one car and no winner chosen: resolve before announcing.
  | { kind: "tied"; cars: AnnouncedCar[] }
  | { kind: "none" };

/** Best of the Rest for one rank. The organizer's chosen winner settles a tie. */
export function bestOfTheRestStatus(items: ResultItem[]): AwardStatus {
  const named = (i: ResultItem): AnnouncedCar => ({
    carName: i.carName ?? String(i.carNumber ?? i.carId),
    racerName: i.racerName ?? "",
    ...(i.pack && { pack: i.pack }),
  });
  if (items.length === 0) return { kind: "none" };
  if (items.length === 1) return { kind: "winner", car: named(items[0]) };
  const chosen = items.find(i => i.winner);
  return chosen ? { kind: "winner", car: named(chosen) } : { kind: "tied", cars: items.map(named) };
}

/** A People's Choice category: the organizer's override, otherwise the vote leader. */
export function peoplesChoiceStatus(cat: CategoryResult): AwardStatus {
  if (cat.winnerCarId != null) {
    const score = cat.scores.find(s => s.carId === cat.winnerCarId);
    return { kind: "winner", car: { carName: score?.carName ?? String(cat.winnerCarId), racerName: "" } };
  }
  if (cat.tie) {
    return {
      kind: "tied",
      cars: cat.scores
        .filter(s => s.totalScore === cat.scores[0]?.totalScore)
        .map(s => ({ carName: s.carName ?? String(s.carId), racerName: "" })),
    };
  }
  return { kind: "none" };
}
