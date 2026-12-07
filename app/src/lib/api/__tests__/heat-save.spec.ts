import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { fetchNextHeat, isHeatScored, saveHeatResults } from "../heats";

const mockFetch = vi.mocked(fetchPinewoodAPI);
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => mockFetch.mockReset());

describe("saveHeatResults (#88)", () => {
  it("sends every lane of the heat in one request", async () => {
    mockFetch.mockResolvedValue(reply(200, [{ id: 11, result: 2 }, { id: 12, result: 1 }]));

    const saved = await saveHeatResults(4, 0, [{ id: "11", result: 2 }, { id: "12", result: 1 }]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/race/4/heat/0/results");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({
      results: [{ laneId: 11, result: 2 }, { laneId: 12, result: 1 }],
    });
    expect(saved).toEqual([{ id: 11, result: 2 }, { id: 12, result: 1 }]);
  });

  it("throws the server's reason when the heat isn't saved", async () => {
    mockFetch.mockResolvedValue(reply(400, { message: "Two cars can't both be in place 1." }));

    await expect(saveHeatResults(4, 0, [{ id: "11", result: 1 }])).rejects.toThrow(
      "Two cars can't both be in place 1.",
    );
  });

  it("says nothing was saved when the server fails", async () => {
    mockFetch.mockResolvedValue(reply(500, { message: "Internal server error" }));

    await expect(saveHeatResults(4, 0, [{ id: "11", result: 1 }])).rejects.toThrow(
      "Could not save the heat. Nothing was saved; try again.",
    );
  });
});

describe("fetchNextHeat (#88)", () => {
  it("returns the next heat to score", async () => {
    mockFetch.mockResolvedValue(reply(200, { next: { raceId: 4, heatId: 1 } }));
    expect(await fetchNextHeat(4, 0)).toEqual({ raceId: 4, heatId: 1 });
    expect(mockFetch.mock.calls[0][0]).toBe("/api/race/4/heat/0/next");
  });

  it("returns null when the stage is done", async () => {
    mockFetch.mockResolvedValue(reply(200, { next: null }));
    expect(await fetchNextHeat(4, 0)).toBeNull();
  });
});

describe("isHeatScored", () => {
  it("is true when every car has a place", () => {
    expect(isHeatScored([{ result: 1 }, { result: 2 }])).toBe(true);
  });

  it("is false while any car has no place", () => {
    expect(isHeatScored([{ result: 1 }, { result: undefined }])).toBe(false);
    expect(isHeatScored([{ result: 1 }, { result: null as unknown as undefined }])).toBe(false);
  });

  it("is false for a heat with no cars", () => {
    expect(isHeatScored([])).toBe(false);
  });
});
