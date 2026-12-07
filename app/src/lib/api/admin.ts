import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";

/** The word an organizer types to confirm a restore. */
export const RESTORE_CONFIRMATION = "RESTORE";

export type CsvExport = "racers" | "cars" | "results";

/** Whether what was typed confirms a restore. Case matters, on purpose. */
export const isRestoreConfirmed = (typed: string) => typed.trim() === RESTORE_CONFIRMATION;

/** Names a download, e.g. pack380-derby-backup-2027-01-30.json. */
export function downloadName(kind: "backup" | CsvExport, date: Date = new Date()): string {
  const day = date.toISOString().slice(0, 10);
  return `pack380-derby-${kind}-${day}.${kind === "backup" ? "json" : "csv"}`;
}

/** Saves a blob through the browser's download, then frees it. */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// The downloads go through fetch so the login password travels in the
// Authorization header, not in a link's URL where it would be logged.
async function download(path: string, filename: string, fallback: string): Promise<void> {
  const res = await fetchPinewoodAPI(path);
  if (!res.ok) throw await errorFromResponse(res, fallback);
  saveBlob(await res.blob(), filename);
}

/** Downloads every table as one JSON file. */
export function downloadBackup(): Promise<void> {
  return download("/api/admin/backup", downloadName("backup"), "Failed to download the backup");
}

/** Downloads racers, cars (no photos) or heat results as CSV. */
export function downloadCsv(kind: CsvExport): Promise<void> {
  return download(`/api/admin/export/${kind}.csv`, downloadName(kind), `Failed to export ${kind}`);
}

export interface RestoreResult {
  restored: Record<string, number>;
}

/** Restores a backup file into an empty database. The server refuses otherwise. */
export async function restoreBackup(file: File, confirmation: string): Promise<RestoreResult> {
  const body = new FormData();
  body.append("file", file);
  body.append("confirm", confirmation);
  const res = await fetchPinewoodAPI("/api/admin/restore", { method: "POST", body });
  if (!res.ok) throw await errorFromResponse(res, "Failed to restore the backup");
  return res.json();
}
