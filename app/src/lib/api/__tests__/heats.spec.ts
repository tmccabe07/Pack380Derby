import { describe, it, expect } from "vitest";
import { formatPlace, groupHeatLanes, HeatEntry } from "../heats";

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
