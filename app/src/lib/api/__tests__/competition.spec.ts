import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { parseLaneList, updateConfiguration, updateFinalMultiplier } from "../competition";

const mockFetch = vi.mocked(fetchPinewoodAPI);
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("updateConfiguration", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("sends lane count and usable lanes in a single PUT /competition/config", async () => {
    mockFetch.mockImplementation(async (path: string) => {
      if (path === "/api/competition/total-lanes") return ok({ numLanes: 4 });
      if (path === "/api/competition/usable-lanes") return ok({ usableLanes: [1, 2, 4] });
      if (path === "/api/voting/category") return ok([]);
      return ok({});
    });

    const result = await updateConfiguration({ numLanes: 4, usableLanes: [1, 2, 4] });

    const writes = mockFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");
    expect(writes).toHaveLength(1);
    expect(writes[0][0]).toBe("/api/competition/config");
    expect(writes[0][1]).toMatchObject({ method: "PUT" });
    expect(JSON.parse(writes[0][1]!.body as string)).toEqual({ numLanes: 4, usableLanes: [1, 2, 4] });
    expect(result).toMatchObject({ numLanes: 4, usableLanes: [1, 2, 4] });
  });

  it("throws the server's message when it rejects the configuration", async () => {
    const message = "Lane 6 isn't on a 5-lane track. Usable lanes must be between 1 and 5. Remove lane 6 or increase the number of lanes.";
    mockFetch.mockResolvedValue(new Response(JSON.stringify({ message, statusCode: 400 }), { status: 400 }));
    await expect(updateConfiguration({ numLanes: 5, usableLanes: [1, 6] })).rejects.toThrow(message);
  });

  it("joins request-validation messages and drops repeats", async () => {
    const body = { message: ["The track can have 1 to 6 lanes.", "The track can have 1 to 6 lanes."], statusCode: 400 };
    mockFetch.mockResolvedValue(new Response(JSON.stringify(body), { status: 400 }));
    await expect(updateConfiguration({ numLanes: 9, usableLanes: [1] })).rejects.toThrow(
      /^The track can have 1 to 6 lanes\.$/,
    );
  });

  it("falls back to a generic message when the server sends none", async () => {
    mockFetch.mockResolvedValue(new Response("Internal Server Error", { status: 500 }));
    await expect(updateConfiguration({ numLanes: 4, usableLanes: [1] })).rejects.toThrow(
      "Failed to update configuration",
    );
  });
});

describe("updateFinalMultiplier", () => {
  it("throws the server's message", async () => {
    const message = "Multipliers must be whole numbers of 1 or more (the number of full heats that advance).";
    vi.mocked(fetchPinewoodAPI).mockResolvedValue(
      new Response(JSON.stringify({ message: [message] }), { status: 400 }),
    );
    await expect(updateFinalMultiplier(0)).rejects.toThrow(message);
  });
});

describe("parseLaneList", () => {
  it.each([
    ["1,2,3,4", [1, 2, 3, 4]],
    [" 1 , 3, 5 ", [1, 3, 5]],
    ["1,2,", [1, 2]],
    ["", []],
  ])("parses %j", (text, expected) => {
    expect(parseLaneList(text)).toEqual(expected);
  });

  it.each(["1,abc,3", "0,1", "1.5", "-1", "1 2"])("rejects %j instead of dropping entries", (text) => {
    expect(parseLaneList(text)).toBeNull();
  });
});
