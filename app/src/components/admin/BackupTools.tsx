"use client";

import { useState } from "react";
import { CsvExport, downloadBackup, downloadCsv, isRestoreConfirmed, restoreBackup, RESTORE_CONFIRMATION } from "@/lib/api/admin";

type Notice = { kind: "ok" | "error"; text: string } | null;

const button = "px-4 py-2 rounded text-white disabled:opacity-50";

/** Organizer tools for the whole event's data: backup, CSV export and restore (#94). */
export default function BackupTools() {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [file, setFile] = useState<File | null>(null);
  const [typed, setTyped] = useState("");

  async function run(name: string, action: () => Promise<string | void>) {
    setBusy(name);
    setNotice(null);
    try {
      const done = await action();
      if (done) setNotice({ kind: "ok", text: done });
    } catch (err) {
      setNotice({ kind: "error", text: err instanceof Error ? err.message : "Something went wrong" });
    } finally {
      setBusy(null);
    }
  }

  const csv = (kind: CsvExport, label: string) => (
    <button key={kind} type="button" disabled={busy !== null} onClick={() => run(kind, () => downloadCsv(kind))} className={`${button} bg-gray-700 hover:bg-gray-800`}>
      {busy === kind ? "Exporting..." : label}
    </button>
  );

  return (
    <div className="space-y-8">
      {notice && (
        <div role={notice.kind === "error" ? "alert" : "status"} className={`p-3 rounded border ${notice.kind === "error" ? "text-red-700 bg-red-50 border-red-200" : "text-green-800 bg-green-50 border-green-200"}`}>
          {notice.text}
        </div>
      )}

      <section className="p-5 border rounded bg-white space-y-3">
        <h2 className="text-xl font-semibold">Download a backup</h2>
        <p className="text-sm text-gray-600">
          Everything in one file: racers, cars with photos, races, heats, results, votes and competition settings. It contains real names, so keep it somewhere private.
        </p>
        <button type="button" disabled={busy !== null} onClick={() => run("backup", () => downloadBackup())} className={`${button} bg-blue-600 hover:bg-blue-700`}>
          {busy === "backup" ? "Preparing..." : "Download backup"}
        </button>
      </section>

      <section className="p-5 border rounded bg-white space-y-3">
        <h2 className="text-xl font-semibold">Export CSV</h2>
        <p className="text-sm text-gray-600">For spreadsheets. Cars are exported without photos. Results have one row per lane with its place.</p>
        <div className="flex flex-wrap gap-3">
          {csv("racers", "Export racers")}
          {csv("cars", "Export cars")}
          {csv("results", "Export results")}
        </div>
      </section>

      <section className="p-5 border border-red-200 rounded bg-white space-y-3">
        <h2 className="text-xl font-semibold text-red-700">Restore from backup</h2>
        <p className="text-sm text-gray-600">
          Loads a backup file into an <strong>empty</strong> database, for example a fresh install. It is refused if the database already has racers, cars or races, and it is all or nothing.
        </p>
        <div>
          <label htmlFor="backup-file" className="block text-sm font-bold mb-1">Backup file</label>
          <input id="backup-file" type="file" accept=".json,application/json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
        </div>
        <div>
          <label htmlFor="restore-confirm" className="block text-sm font-bold mb-1">Type {RESTORE_CONFIRMATION} to confirm</label>
          <input id="restore-confirm" type="text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="border p-2 w-48" />
        </div>
        <button
          type="button"
          disabled={busy !== null || !file || !isRestoreConfirmed(typed)}
          onClick={() =>
            file &&
            run("restore", async () => {
              const { restored } = await restoreBackup(file, typed.trim());
              setFile(null);
              setTyped("");
              return `Restored ${restored.racer ?? 0} racers, ${restored.car ?? 0} cars and ${restored.race ?? 0} races.`;
            })
          }
          className={`${button} bg-red-600 hover:bg-red-700`}
        >
          {busy === "restore" ? "Restoring..." : "Restore backup"}
        </button>
      </section>
    </div>
  );
}
