import { isIncomplete, RaceResult } from "@/lib/api/races";
import { ordinal } from "@/lib/display/nowRacing";

/**
 * Explains a final's order where scores are equal: by car id, a note for each
 * car whose place was settled by a run-off (#87). Only a run-off gives cars
 * with the same total different places. Cars still tied share a place and get
 * no note.
 */
export function runoffNotes(results: RaceResult[]): Map<number, string> {
  const placed = results.filter((r) => r.place !== undefined && !isIncomplete(r));
  const notes = new Map<number, string>();
  for (const r of placed) {
    const places = placed.filter((o) => o.weightedTotal === r.weightedTotal).map((o) => o.place!);
    // Alone on this score, or still sharing the place with another car.
    if (places.filter((p) => p === r.place).length !== 1 || places.length < 2) continue;
    notes.set(r.carId, r.place === Math.min(...places) ? "won run-off" : `placed ${ordinal(r.place!)} by run-off`);
  }
  return notes;
}
