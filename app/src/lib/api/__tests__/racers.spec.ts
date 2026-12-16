import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { fetchRacerById, importRacers, ROSTER_TEMPLATE_CSV } from "../racers";

const mockFetch = vi.mocked(fetchPinewoodAPI);
beforeEach(() => mockFetch.mockReset());

describe("fetchRacerById", () => {
  it("throws the server's message when the racer doesn't exist", async () => {
    const body = { message: "Racer with 999 does not exist.", error: "Not Found", statusCode: 404 };
    mockFetch.mockResolvedValue(new Response(JSON.stringify(body), { status: 404 }));
    await expect(fetchRacerById("999")).rejects.toThrow("Racer with 999 does not exist.");
  });
});

describe("importRacers (#155)", () => {
  it("uploads the CSV as a form and returns the counts and failed rows", async () => {
    const result = { success: 2, failed: 1, errors: ["Failed to import racer from line: x. Error: Name is required"] };
    mockFetch.mockResolvedValue(new Response(JSON.stringify(result), { status: 201 }));
    const file = new File(["name,den,rank,racertype\n"], "roster.csv", { type: "text/csv" });

    await expect(importRacers(file)).resolves.toEqual(result);

    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/racer/import");
    expect(init?.method).toBe("POST");
    expect(((init?.body as FormData).get("file") as File).name).toBe("roster.csv");
  });

  it("throws the server's message, e.g. a bad header", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ message: "CSV import failed: Invalid CSV header." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(importRacers(new File(["x"], "r.csv"))).rejects.toThrow(/Invalid CSV header/);
  });
});

describe("roster template (#155)", () => {
  it("starts with the header the server requires and every example row imports as 4 fields", () => {
    const [header, ...rows] = ROSTER_TEMPLATE_CSV.trim().split(/\r?\n/);
    expect(header).toBe("name,den,rank,racertype");
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.split(",")).toHaveLength(4);
  });
});
