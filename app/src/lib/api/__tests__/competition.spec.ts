import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { getCompetitionConfig, parseLaneList, updateConfiguration, updateMultipliers, updateVotingCategories } from "../competition";

const mockFetch = vi.mocked(fetchPinewoodAPI);
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const CONFIG = { numLanes: 4, usableLanes: [1, 2, 4], usableLaneCount: 3, semifinalMultiplier: 2, finalMultiplier: 1 };

describe("getCompetitionConfig", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("reads lanes and multipliers from GET /competition/config", async () => {
    mockFetch.mockResolvedValue(ok(CONFIG));
    await expect(getCompetitionConfig()).resolves.toEqual(CONFIG);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/competition/config");
  });
});

describe("updateConfiguration", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("sends lane count and usable lanes in a single PUT /competition/config", async () => {
    mockFetch.mockResolvedValue(ok(CONFIG));

    const result = await updateConfiguration({ numLanes: 4, usableLanes: [1, 2, 4] });

    // The PUT response is the updated config, so no follow-up read is needed.
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/competition/config");
    expect(init).toMatchObject({ method: "PUT" });
    expect(JSON.parse(init!.body as string)).toEqual({ numLanes: 4, usableLanes: [1, 2, 4] });
    expect(result).toEqual(CONFIG);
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

describe("updateMultipliers", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("sends both multipliers in a single PUT /competition/config", async () => {
    mockFetch.mockResolvedValue(ok({ ...CONFIG, semifinalMultiplier: 3, finalMultiplier: 2 }));

    const result = await updateMultipliers({ semifinalMultiplier: 3, finalMultiplier: 2 });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/competition/config");
    expect(init).toMatchObject({ method: "PUT" });
    expect(JSON.parse(init!.body as string)).toEqual({ semifinalMultiplier: 3, finalMultiplier: 2 });
    expect(result).toMatchObject({ semifinalMultiplier: 3, finalMultiplier: 2 });
  });

  it("throws the server's message", async () => {
    const message = "Multipliers must be whole numbers of 1 or more (the number of full heats that advance).";
    mockFetch.mockResolvedValue(new Response(JSON.stringify({ message: [message] }), { status: 400 }));
    await expect(updateMultipliers({ semifinalMultiplier: 2, finalMultiplier: 0 })).rejects.toThrow(message);
  });

  it("falls back to a generic message when the server sends none", async () => {
    mockFetch.mockResolvedValue(new Response("Internal Server Error", { status: 500 }));
    await expect(updateMultipliers({ semifinalMultiplier: 2, finalMultiplier: 1 })).rejects.toThrow(
      "Failed to update multipliers",
    );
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

describe("updateVotingCategories", () => {
  const existing = [
    { id: 1, name: "Best Paint", description: "old" },
    { id: 2, name: "Funniest", description: "" },
  ];
  const fail = (status: number, message?: string) =>
    new Response(JSON.stringify(message ? { message } : {}), { status });
  const methods = () => mockFetch.mock.calls.map((c) => (c[1] as RequestInit | undefined)?.method ?? "GET");

  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("deletes, creates and updates, then returns the server's list", async () => {
    const reloaded = [
      { id: 1, name: "Best Paint", description: "new" },
      { id: 3, name: "Fastest Look", description: "" },
    ];
    mockFetch
      .mockResolvedValueOnce(ok(existing)) // existing
      .mockResolvedValueOnce(ok({})) // DELETE Funniest
      .mockResolvedValueOnce(ok({})) // PATCH Best Paint
      .mockResolvedValueOnce(ok({})) // POST Fastest Look
      .mockResolvedValueOnce(ok(reloaded)); // reload
    const result = await updateVotingCategories([
      { name: "Best Paint", description: "new" },
      { name: "Fastest Look", description: "" },
    ]);
    expect(result).toEqual(reloaded);
    expect(methods()).toEqual(["GET", "DELETE", "PATCH", "POST", "GET"]);
  });

  it("throws the server's message when a delete fails", async () => {
    mockFetch.mockResolvedValueOnce(ok(existing)).mockResolvedValueOnce(fail(409, "Category has votes."));
    await expect(updateVotingCategories([{ name: "Best Paint", description: "old" }])).rejects.toThrow(
      "Category has votes.",
    );
  });

  it("throws the server's message when a create fails", async () => {
    mockFetch.mockResolvedValueOnce(ok(existing)).mockResolvedValueOnce(fail(400, "Name is too long."));
    await expect(updateVotingCategories([...existing, { name: "New", description: "" }])).rejects.toThrow(
      "Name is too long.",
    );
  });

  it("throws the server's message when an update fails", async () => {
    mockFetch.mockResolvedValueOnce(ok(existing)).mockResolvedValueOnce(fail(400, "Description is too long."));
    await expect(
      updateVotingCategories([
        { name: "Best Paint", description: "x" },
        { name: "Funniest", description: "" },
      ]),
    ).rejects.toThrow("Description is too long.");
  });

  it("falls back to a message naming the category when the server sends none", async () => {
    mockFetch.mockResolvedValueOnce(ok(existing)).mockResolvedValueOnce(fail(500));
    await expect(updateVotingCategories([...existing, { name: "New", description: "" }])).rejects.toThrow(
      'Failed to create voting category "New"',
    );
  });

  it("does not reload after a failed write", async () => {
    mockFetch.mockResolvedValueOnce(ok(existing)).mockResolvedValueOnce(fail(400, "Nope."));
    await expect(updateVotingCategories([...existing, { name: "New", description: "" }])).rejects.toThrow();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
