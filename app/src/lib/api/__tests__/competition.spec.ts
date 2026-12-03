import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { updateConfiguration } from "../competition";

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

  it("throws when the server rejects the configuration", async () => {
    mockFetch.mockResolvedValue(new Response("{}", { status: 400 }));
    await expect(updateConfiguration({ numLanes: 4, usableLanes: [5] })).rejects.toThrow(
      "Failed to update configuration",
    );
  });
});
