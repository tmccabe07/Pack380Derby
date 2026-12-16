import { describe, it, expect } from "vitest";
import { formatPlace, groupHeatLanes, HeatEntry, placeErrors, withEmptyLanes } from "../heats";

describe("formatPlace", () => {
  it("shows a place as its number", () => {
    expect(formatPlace(1)).toBe("1");
    expect(formatPlace(6)).toBe("6");
  });

  it("shows a dash for a lane that hasn't been scored", () => {
    expect(formatPlace(null)).toBe("—");
    expect(formatPlace(undefined)).toBe("—");
    expect(formatPlace(0)).toBe("—");
  });
});

describe("groupHeatLanes", () => {
  it("groups lanes by heatId", () => {
    const lanes: HeatEntry[] = [
      { lane: 1, carId: "a", heatId: "h1" },
      { lane: 2, carId: "b", heatId: "h1" },
      { lane: 1, carId: "c", heatId: "h2" }
    ];
    const grouped = groupHeatLanes(lanes);
    expect(Object.keys(grouped)).toHaveLength(2);
    expect(grouped["h1"]).toHaveLength(2);
    expect(grouped["h2"]).toHaveLength(1);
  });
});

describe("withEmptyLanes", () => {
  it("fills in usable lanes that have no car as empty", () => {
    const entries = [{ lane: 2, carId: "a" }, { lane: 5, carId: "b" }];
    expect(withEmptyLanes(entries, [1, 2, 3, 5])).toEqual([
      { lane: 1, entry: null },
      { lane: 2, entry: entries[0] },
      { lane: 3, entry: null },
      { lane: 5, entry: entries[1] },
    ]);
  });

  it("returns lanes in order for a full heat", () => {
    const entries = [{ lane: 2, carId: "b" }, { lane: 1, carId: "a" }];
    expect(withEmptyLanes(entries, [1, 2]).map((s) => s.entry?.carId)).toEqual(["a", "b"]);
  });

  it("still shows a car on a lane that is no longer usable", () => {
    const entries = [{ lane: 4, carId: "a" }];
    expect(withEmptyLanes(entries, [1, 2])).toEqual([
      { lane: 1, entry: null },
      { lane: 2, entry: null },
      { lane: 4, entry: entries[0] },
    ]);
  });

  it("shows only the cars when the usable lanes aren't known", () => {
    const entries = [{ lane: 3, carId: "a" }];
    expect(withEmptyLanes(entries, [])).toEqual([{ lane: 3, entry: entries[0] }]);
  });
});

describe("placeErrors", () => {
  it("accepts places 1 to 4 for a heat of 4 cars, such as 6 lanes with 2 empty", () => {
    expect(placeErrors([3, 1, 4, 2])).toEqual([null, null, null, null]);
  });

  it("rejects places beyond the number of cars", () => {
    expect(placeErrors([1, 2, 3, 5])).toEqual([null, null, null, "Place must be 1-4"]);
    expect(placeErrors([1, 2, 3, 6])[3]).toBe("Place must be 1-4");
  });

  it("rejects missing, zero and fractional places", () => {
    expect(placeErrors(["", 0, 1.5])).toEqual(["Place must be 1-3", "Place must be 1-3", "Place must be 1-3"]);
    expect(placeErrors([null, undefined])).toEqual(["Place must be 1-2", "Place must be 1-2"]);
  });

  it("flags a repeated place", () => {
    expect(placeErrors([1, 1, 2])).toEqual([null, "Duplicate place", null]);
  });
});
