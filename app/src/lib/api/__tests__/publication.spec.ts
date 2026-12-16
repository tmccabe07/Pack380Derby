import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { RaceType } from "../races";
import { RacerType } from "../racers";
import { fetchPublication, isPublishableStage, setBestOfTheRestWinner, setRoundPublished } from "../publication";

const mockFetch = vi.mocked(fetchPinewoodAPI);
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const fail = (status: number, message: string) => new Response(JSON.stringify({ message }), { status });

beforeEach(() => mockFetch.mockReset());

describe("results publication API (#97)", () => {
  it("only gates the semifinal and final", () => {
    expect(isPublishableStage(RaceType.Semifinal)).toBe(true);
    expect(isPublishableStage(RaceType.Final)).toBe(true);
    expect(isPublishableStage(RaceType.Preliminary)).toBe(false);
  });

  it("reads what is published", async () => {
    mockFetch.mockResolvedValue(ok([{ racerType: "cub", stage: 30, published: true }]));
    await expect(fetchPublication()).resolves.toHaveLength(1);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/publication");
  });

  it("publishes a division's final with PUT", async () => {
    mockFetch.mockResolvedValue(ok([]));
    await setRoundPublished(RacerType.CUB, RaceType.Final, true);
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("/api/publication/cub/30");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual({ published: true });
  });

  it("passes on the server's reason when publishing is refused", async () => {
    mockFetch.mockResolvedValue(fail(400, "The cub final still has 2 unscored heats. Score them before publishing."));
    await expect(setRoundPublished(RacerType.CUB, RaceType.Final, true)).rejects.toThrow(/unscored heats/);
  });

  it("chooses and clears the winner of a tied Best of the Rest rank", async () => {
    mockFetch.mockResolvedValue(ok({}));
    await setBestOfTheRestWinner("wolf", 17);
    await setBestOfTheRestWinner("wolf", null);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/publication/best-of-the-rest/winner/wolf");
    expect(JSON.parse(String(mockFetch.mock.calls[0][1]?.body))).toEqual({ carId: 17 });
    expect(JSON.parse(String(mockFetch.mock.calls[1][1]?.body))).toEqual({ carId: null });
  });

  it("passes on the server's reason when the car isn't tied", async () => {
    mockFetch.mockResolvedValue(fail(400, "Car 5 isn't tied for wolf Best of the Rest."));
    await expect(setBestOfTheRestWinner("wolf", 5)).rejects.toThrow(/isn't tied/);
  });
});
