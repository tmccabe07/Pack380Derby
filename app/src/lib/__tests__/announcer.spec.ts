import { describe, it, expect } from "vitest";
import { bestOfTheRestStatus, finalPlaceLines, peoplesChoiceStatus, announcedName } from "../announcer";
import type { RaceResult } from "../api/races";
import type { ResultItem } from "../api/results";
import type { CategoryResult } from "../api/voting";

const res = (carId: number, place?: number) =>
  ({ carId, carName: `Car ${carId}`, racerName: `Racer ${carId}`, place, weightedTotal: 0 }) as RaceResult;
const item = (carId: number, winner?: boolean) =>
  ({ carId, winner, carName: `Car ${carId}`, racerName: `Racer ${carId}` }) as ResultItem;
const cat = (over: Partial<CategoryResult>): CategoryResult => ({
  categoryId: 1, name: "Best Paint", description: null, scores: [], tie: false,
  computedWinnerCarId: null, overrideCarId: null, overrideNote: null, winnerCarId: null, published: false, ...over,
});

describe("announcer sheet (#97)", () => {
  it("keeps the server's order and places, flagging shared places", () => {
    const lines = finalPlaceLines([res(1, 1), res(2, 2), res(3, 2), res(4, 4)]);
    expect(lines.map(l => l.place)).toEqual([1, 2, 2, 4]);
    expect(lines.map(l => l.tied)).toEqual([false, true, true, false]);
  });

  it("falls back to list position when no places are given", () => {
    expect(finalPlaceLines([res(7), res(8)]).map(l => l.place)).toEqual([1, 2]);
  });

  it("Best of the Rest: a single car wins, a chosen car settles a tie, an unsettled tie is flagged", () => {
    expect(bestOfTheRestStatus([item(1)])).toMatchObject({ kind: "winner", car: { carName: "Car 1", racerName: "Racer 1" } });
    expect(bestOfTheRestStatus([item(1), item(2, true)])).toMatchObject({ kind: "winner", car: { carName: "Car 2" } });
    expect(bestOfTheRestStatus([item(1), item(2)])).toMatchObject({ kind: "tied" });
    expect(bestOfTheRestStatus([])).toEqual({ kind: "none" });
  });

  it("People's Choice: winner (override or leader), unsettled tie, or none", () => {
    const scores = [{ carId: 5, carName: "Five", totalScore: 9 }, { carId: 6, carName: "Six", totalScore: 9 }, { carId: 7, carName: "Seven", totalScore: 3 }];
    expect(peoplesChoiceStatus(cat({ scores, tie: true }))).toMatchObject({ kind: "tied", cars: [{ carName: "Five" }, { carName: "Six" }] });
    expect(peoplesChoiceStatus(cat({ scores, tie: true, winnerCarId: 6 }))).toMatchObject({ kind: "winner", car: { carName: "Six" } });
    expect(peoplesChoiceStatus(cat({}))).toEqual({ kind: "none" });
  });
});

describe("announcedName", () => {
  it("names the pack after the racer in a multi-pack event", () => {
    expect(announcedName({ carName: "Bolt", racerName: "Ann", pack: "12" })).toBe("Bolt (Ann, Pack 12)");
    expect(announcedName({ carName: "Bolt", racerName: "" })).toBe("Bolt");
  });
});
