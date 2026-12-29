import { describe, it, expect } from "vitest";
import { RaceResult } from "../../api/races";
import { runoffNotes } from "../runoff-notes";

/** Final results as [carId, total, place]. */
const final = (...rows: [number, number, number][]) =>
  rows.map(([carId, weightedTotal, place]) => ({ carId, weightedTotal, place }) as RaceResult);

describe("runoffNotes", () => {
  it("explains two cars with one score and different places", () => {
    expect([...runoffNotes(final([4, 300, 1], [9, 300, 2], [7, 500, 3]))]).toEqual([
      [4, "won run-off"],
      [9, "placed 2nd by run-off"],
    ]);
  });

  it("says nothing while cars are still tied", () => {
    expect(runoffNotes(final([4, 300, 1], [9, 300, 1])).size).toBe(0);
  });

  it("notes only the car a run-off separated from a remaining tie", () => {
    expect([...runoffNotes(final([1, 300, 1], [2, 300, 1], [3, 300, 3]))]).toEqual([[3, "placed 3rd by run-off"]]);
  });

  it("says nothing when the scores differ", () => {
    expect(runoffNotes(final([4, 300, 1], [9, 400, 2])).size).toBe(0);
  });
});
