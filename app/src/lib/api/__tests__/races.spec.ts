import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { deleteRace, groupRunoffResults, placesLabel, runoffHeatLabels } from "../races";

const mockFetch = vi.mocked(fetchPinewoodAPI);
beforeEach(() => mockFetch.mockReset());

describe("placesLabel", () => {
  it("names the range of places a run-off decides", () => {
    expect(placesLabel(1, 2)).toBe("places 1–2");
    expect(placesLabel(3, 5)).toBe("places 3–5");
  });

  it("names a single place", () => {
    expect(placesLabel(3, 3)).toBe("place 3");
  });
});

describe("runoffHeatLabels", () => {
  it("labels each heat of the given run-off race by heat ID", () => {
    const heats = [
      { raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 },
      { raceId: 9, heatId: 1, fromPlace: 3, toPlace: 4 },
      { raceId: 10, heatId: 0, fromPlace: 3, toPlace: 4 },
    ];
    expect(runoffHeatLabels(9, heats)).toEqual({
      "0": "Run-off for places 1–2",
      "1": "Run-off for places 3–4",
    });
  });

  it("returns no labels for a race that isn't a run-off", () => {
    expect(runoffHeatLabels(3, [{ raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 }])).toEqual({});
  });
});

describe("groupRunoffResults", () => {
  const lane = (raceId: number, heatId: number, carId: number, result?: number) => ({ raceId, heatId, carId, lane: carId, result });
  const runoffHeats = [
    { raceId: 9, heatId: 0, fromPlace: 1, toPlace: 2 },
    { raceId: 9, heatId: 1, fromPlace: 3, toPlace: 4 },
  ];

  it("groups lanes by heat with the places each heat decides, winner first", () => {
    const groups = groupRunoffResults(
      [lane(9, 1, 3, 2), lane(9, 0, 1, 2), lane(9, 1, 4, 1), lane(9, 0, 2, 1)],
      runoffHeats
    );
    expect(groups.map(g => [g.label, g.lanes.map(l => l.carId)])).toEqual([
      ["Run-off for places 1–2", [2, 1]],
      ["Run-off for places 3–4", [4, 3]],
    ]);
  });

  it("lists unscored lanes last", () => {
    const groups = groupRunoffResults([lane(9, 0, 1), lane(9, 0, 2, 1)], runoffHeats);
    expect(groups[0].lanes.map(l => l.carId)).toEqual([2, 1]);
  });

  it("orders run-offs oldest first and falls back to the heat number", () => {
    const groups = groupRunoffResults([lane(12, 0, 5, 1), lane(9, 0, 1, 1)], runoffHeats);
    expect(groups.map(g => g.label)).toEqual(["Run-off for places 1–2", "Run-off heat 1"]);
  });
});

describe("deleteRace (#94)", () => {
  it("deletes the race by id", async () => {
    mockFetch.mockResolvedValue(new Response("{}", { status: 200 }));
    await deleteRace(4);
    expect(mockFetch).toHaveBeenCalledWith("/api/race/4", { method: "DELETE" });
  });

  it("throws the server's reason when a later stage depends on the race", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ message: "Race 4 can't be deleted because race 8 (Semifinal) was created from it." }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(deleteRace(4)).rejects.toThrow(/race 8/);
  });
});
