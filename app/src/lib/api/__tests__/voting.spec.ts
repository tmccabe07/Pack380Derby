import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import {
  clearCategoryWinner,
  getPublishedWinners,
  getVotingResults,
  setCategoryPublished,
  setCategoryWinner,
} from "../voting";

const mockFetch = vi.mocked(fetchPinewoodAPI);
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const fail = (status: number, message: string) => new Response(JSON.stringify({ message }), { status });

beforeEach(() => mockFetch.mockReset());

describe("People's Choice API", () => {
  it("reads organizer results from GET /voting/results", async () => {
    mockFetch.mockResolvedValue(ok([{ categoryId: 1 }]));
    await expect(getVotingResults()).resolves.toEqual([{ categoryId: 1 }]);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/voting/results");
  });

  it("reads public winners from GET /voting/winners", async () => {
    mockFetch.mockResolvedValue(ok([]));
    await getPublishedWinners();
    expect(mockFetch.mock.calls[0][0]).toBe("/api/voting/winners");
  });

  it("sets a winner with a trimmed note", async () => {
    mockFetch.mockResolvedValue(ok({}));
    await setCategoryWinner(2, 7, "  tie broken  ");
    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/voting/category/2/winner");
    expect(init).toMatchObject({ method: "PUT" });
    expect(JSON.parse(init!.body as string)).toEqual({ carId: 7, note: "tie broken" });
  });

  it("leaves the note out when it is blank", async () => {
    mockFetch.mockResolvedValue(ok({}));
    await setCategoryWinner(2, 7, "   ");
    expect(JSON.parse(mockFetch.mock.calls[0][1]!.body as string)).toEqual({ carId: 7 });
  });

  it("clears an override with DELETE", async () => {
    mockFetch.mockResolvedValue(ok({}));
    await clearCategoryWinner(2);
    expect(mockFetch.mock.calls[0][0]).toBe("/api/voting/category/2/winner");
    expect(mockFetch.mock.calls[0][1]).toMatchObject({ method: "DELETE" });
  });

  it("publishes and unpublishes with PUT", async () => {
    mockFetch.mockResolvedValue(ok({}));
    await setCategoryPublished(3, true);
    await setCategoryPublished(3, false);
    expect(mockFetch.mock.calls.map(([, init]) => JSON.parse(init!.body as string))).toEqual([
      { published: true },
      { published: false },
    ]);
  });

  it("surfaces the server's reason when publishing a tie fails", async () => {
    mockFetch.mockResolvedValue(fail(400, "Votes are tied. Choose a winner before publishing."));
    await expect(setCategoryPublished(3, true)).rejects.toThrow("Votes are tied. Choose a winner before publishing.");
  });
});
