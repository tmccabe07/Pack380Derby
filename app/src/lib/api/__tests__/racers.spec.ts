import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { fetchRacerById } from "../racers";

const mockFetch = vi.mocked(fetchPinewoodAPI);

describe("fetchRacerById", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("throws the server's message when the racer doesn't exist", async () => {
    const body = { message: "Racer with 999 does not exist.", error: "Not Found", statusCode: 404 };
    mockFetch.mockResolvedValue(new Response(JSON.stringify(body), { status: 404 }));
    await expect(fetchRacerById("999")).rejects.toThrow("Racer with 999 does not exist.");
  });
});
