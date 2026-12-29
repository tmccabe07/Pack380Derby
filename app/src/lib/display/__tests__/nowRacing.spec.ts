import { describe, it, expect } from "vitest";
import {
  betweenRoundsSlide,
  DisplayHeat,
  displayMode,
  fromHeatLanes,
  heatTitle,
  inFinishingOrder,
  isScored,
  latestScoredHeatBefore,
  ordinal,
  sameHeat,
  shortName,
  standingsRows, racerLine
} from "../nowRacing";
import { RaceResult, RaceType } from "@/lib/api/races";
import { RankType } from "@/lib/api/racers";

function heat(results: Array<number | null>, overrides: Partial<DisplayHeat> = {}): DisplayHeat {
  return {
    raceId: 4,
    heatId: 2,
    raceType: 10,
    racerType: "cub",
    lanes: results.map((result, i) => ({
      lane: i + 1,
      carId: 10 + i,
      carNumber: 100 + i,
      carName: `Car ${10 + i}`,
      racerName: `Racer ${10 + i}`,
      result,
    })),
    ...overrides,
  };
}

describe("shortName", () => {
  it("shows first name and last initial", () => {
    expect(shortName("Timmy Johnson")).toBe("Timmy J.");
  });

  it("keeps a middle name with the first name", () => {
    expect(shortName("Mary Ann van der Berg")).toBe("Mary Ann van der B.");
  });

  it("leaves a single name alone", () => {
    expect(shortName("Cher")).toBe("Cher");
  });

  it("is empty for a missing name", () => {
    expect(shortName(undefined)).toBe("");
    expect(shortName("   ")).toBe("");
  });
});

describe("ordinal", () => {
  it.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [4, "4th"],
    [11, "11th"],
    [12, "12th"],
    [21, "21st"],
  ])("%i is %s", (n, text) => {
    expect(ordinal(n)).toBe(text);
  });
});

describe("heat helpers", () => {
  it("titles a heat with division, stage and 1-based heat number", () => {
    expect(heatTitle(heat([null]))).toBe("Cub Preliminary · Heat 3");
  });

  it("is scored only when every car has a place", () => {
    expect(isScored(heat([1, 2]))).toBe(true);
    expect(isScored(heat([1, null]))).toBe(false);
    expect(isScored(heat([]))).toBe(false);
    expect(isScored(null)).toBe(false);
  });

  it("compares heats by race and heat", () => {
    expect(sameHeat({ raceId: 4, heatId: 2 }, { raceId: 4, heatId: 2 })).toBe(true);
    expect(sameHeat({ raceId: 4, heatId: 2 }, { raceId: 5, heatId: 2 })).toBe(false);
    expect(sameHeat(null, { raceId: 4, heatId: 2 })).toBe(false);
  });

  it("lists cars in finishing order", () => {
    expect(inFinishingOrder(heat([3, 1, 2])).map((l) => l.carId)).toEqual([11, 12, 10]);
  });

  it("converts heat lanes from the API, in lane order", () => {
    const converted = fromHeatLanes([
      { lane: 3, carId: 7, result: undefined, raceId: 4, heatId: 1, raceType: 20, racerType: "cub", car: { id: 7, carNumber: 3, name: "Zoom", racer: { id: 1, name: "Ali Khan" } } },
      { lane: 1, carId: 5, result: 2, raceId: 4, heatId: 1, raceType: 20, racerType: "cub", car: { id: 5, carNumber: 12, name: "Rocket", racer: { id: 2, name: "Sam Lee" } } },
    ]);
    expect(converted).toEqual({
      raceId: 4,
      heatId: 1,
      raceType: 20,
      racerType: "cub",
      lanes: [
        { lane: 1, carId: 5, carNumber: 12, carName: "Rocket", racerName: "Sam Lee", result: 2 },
        { lane: 3, carId: 7, carNumber: 3, carName: "Zoom", racerName: "Ali Khan", result: null },
      ],
    });
    expect(fromHeatLanes([])).toBeNull();
  });
});

describe("displayMode", () => {
  it("waits until a heat has been set", () => {
    expect(displayMode({ current: null, flashing: false, hasNext: undefined })).toBe("waiting");
  });

  it("shows the current heat while it's racing", () => {
    expect(displayMode({ current: heat([null, null]), flashing: false, hasNext: true })).toBe("racing");
  });

  it("flashes a just-saved heat first", () => {
    expect(displayMode({ current: heat([null]), flashing: true, hasNext: true })).toBe("flash");
  });

  it("keeps showing a scored heat while the round has heats left", () => {
    expect(displayMode({ current: heat([1, 2]), flashing: false, hasNext: true })).toBe("racing");
  });

  it("goes between rounds once the round's last heat is scored", () => {
    expect(displayMode({ current: heat([1, 2]), flashing: false, hasNext: false })).toBe("between-rounds");
  });

  it("stays on the last heat until it's scored", () => {
    expect(displayMode({ current: heat([1, null]), flashing: false, hasNext: false })).toBe("racing");
  });
});

describe("standingsRows", () => {
  const result = (carId: number, weightedTotal: number, place?: number): RaceResult => ({
    carId,
    weightedTotal,
    place,
    rank: "lion" as RankType,
    raceType: RaceType.Preliminary,
  });
  const cars = new Map([
    [1, { carNumber: 21, name: "Rocket", racerName: "Timmy Johnson" }],
    [2, { carNumber: 22, name: "Bolt", racerName: "Sarah Martinez" }],
    [3, { carNumber: 23, name: "Zoom", racerName: "Ali Khan" }],
  ]);

  it("leaves off cars with heats still to run", () => {
    const rows = standingsRows(
      [
        { ...result(1, 800), heatsRun: 4, heatsScheduled: 4 },
        { ...result(2, 100), heatsRun: 1, heatsScheduled: 4 },
      ],
      cars,
    );
    expect(rows.map((r) => [r.place, r.carId])).toEqual([[1, 1]]);
  });

  it("orders by total, best first, and shares a place on a tie", () => {
    const rows = standingsRows([result(3, 900), result(1, 500), result(2, 500)], cars);
    expect(rows.map((r) => [r.place, r.carId])).toEqual([
      [1, 1],
      [1, 2],
      [3, 3],
    ]);
    expect(rows[0]).toEqual({ place: 1, carId: 1, carNumber: 21, carName: "Rocket", racerName: "Timmy J." });
  });

  it("uses the server's order and places when it sends them", () => {
    const rows = standingsRows([result(2, 500, 1), result(1, 500, 2)], cars);
    expect(rows.map((r) => [r.place, r.carId])).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  it("shows at most the top ten", () => {
    const many = Array.from({ length: 15 }, (_, i) => result(i + 1, (i + 1) * 100));
    expect(standingsRows(many, cars)).toHaveLength(10);
  });
});

describe("betweenRoundsSlide", () => {
  it("shows the standings, then three photos, then the standings again", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => betweenRoundsSlide(i, 5))).toEqual([
      "standings", 0, 1, 2, "standings", 3, 4, 0, "standings",
    ]);
  });

  it("only shows the standings when no car has a photo", () => {
    expect([0, 1, 2].map((i) => betweenRoundsSlide(i, 0))).toEqual(["standings", "standings", "standings"]);
  });
});

describe("latestScoredHeatBefore", () => {
  const lane = (heatId: number, lane: number, result: number | undefined) => ({
    lane,
    carId: heatId * 10 + lane,
    result,
    raceId: 7,
    heatId,
    raceType: 30,
    racerType: "sibling",
    car: { id: heatId * 10 + lane, name: `Car ${heatId * 10 + lane}` },
  });

  it("finds the latest fully scored heat before the current one", () => {
    const lanes = [lane(0, 1, 1), lane(0, 2, 2), lane(1, 1, 2), lane(1, 2, 1), lane(2, 1, undefined)];
    const found = latestScoredHeatBefore(lanes, 2);
    expect(found?.heatId).toBe(1);
    expect(found?.lanes.map((l) => l.result)).toEqual([2, 1]);
  });

  it("skips a heat that isn't fully scored", () => {
    const lanes = [lane(0, 1, 1), lane(0, 2, 2), lane(1, 1, 1), lane(1, 2, undefined)];
    expect(latestScoredHeatBefore(lanes, 2)?.heatId).toBe(0);
  });

  it("ignores the current heat and later ones", () => {
    const lanes = [lane(1, 1, 1), lane(1, 2, 2), lane(2, 1, 1)];
    expect(latestScoredHeatBefore(lanes, 1)).toBeNull();
  });
});

describe("betweenRoundsSlide with den and rank standings", () => {
  const slides = (count: number, photos: number, info: Parameters<typeof betweenRoundsSlide>[2]) =>
    Array.from({ length: count }, (_, i) => betweenRoundsSlide(i, photos, info));

  it("shows every info slide, then three photos, and carries on through the photos", () => {
    expect(slides(12, 5, ["standings", "dens", "ranks"])).toEqual([
      "standings", "dens", "ranks", 0, 1, 2,
      "standings", "dens", "ranks", 3, 4, 0,
    ]);
  });

  it("alternates the info slides when there are no photos", () => {
    expect(slides(4, 0, ["waiting", "dens", "ranks"])).toEqual(["waiting", "dens", "ranks", "waiting"]);
  });

  it("shows only photos when there is nothing else to show", () => {
    expect(slides(3, 2, [])).toEqual([0, 1, 0]);
    expect(slides(1, 0, [])).toEqual(["waiting"]);
  });
});

describe("racerLine", () => {
  it("adds the pack only when there is one", () => {
    expect(racerLine("Timmy Johnson", "12")).toBe("Timmy J. · Pack 12");
    expect(racerLine("Timmy Johnson")).toBe("Timmy J.");
  });
});
