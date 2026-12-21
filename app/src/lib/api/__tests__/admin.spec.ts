import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api", () => ({ fetchPinewoodAPI: vi.fn() }));

import { fetchPinewoodAPI } from "../api";
import { downloadName, isRestoreConfirmed, restoreBackup } from "../admin";

const mockFetch = vi.mocked(fetchPinewoodAPI);
beforeEach(() => mockFetch.mockReset());

describe("isRestoreConfirmed (#94)", () => {
  it("needs the exact word, ignoring surrounding spaces", () => {
    expect(isRestoreConfirmed("RESTORE")).toBe(true);
    expect(isRestoreConfirmed("  RESTORE ")).toBe(true);
    expect(isRestoreConfirmed("restore")).toBe(false);
    expect(isRestoreConfirmed("")).toBe(false);
  });
});

describe("downloadName", () => {
  it("names a backup and a CSV with the date", () => {
    const day = new Date("2027-01-30T12:00:00Z");
    expect(downloadName("backup", day)).toBe("pack380-derby-backup-2027-01-30.json");
    expect(downloadName("cars", day)).toBe("pack380-derby-cars-2027-01-30.csv");
  });
});

describe("restoreBackup", () => {
  it("uploads the file and the confirmation as a form", async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify({ restored: { racer: 2 } }), { status: 201 }));
    const file = new File(["{}"], "backup.json");

    const result = await restoreBackup(file, "RESTORE");

    const [path, init] = mockFetch.mock.calls[0];
    expect(path).toBe("/api/admin/restore");
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect(body.get("confirm")).toBe("RESTORE");
    expect((body.get("file") as File).name).toBe("backup.json");
    expect(result.restored.racer).toBe(2);
  });

  it("throws the server's reason, e.g. a database that isn't empty", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ message: "Restore only works into an empty database." }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(restoreBackup(new File(["{}"], "b.json"), "RESTORE")).rejects.toThrow(/empty database/);
  });
});
