"use client";
import { useState } from "react";
import Link from "next/link";
import Layout from "@/components/Layout";
import { useAdmin } from "@/hooks/useAdmin";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import {
  importRacers,
  RosterImportResult,
  ROSTER_TEMPLATE_CSV,
  ROSTER_TEMPLATE_FILENAME,
  ROSTER_TEMPLATE_MULTI_PACK_CSV,
} from "@/lib/api/racers";

export default function ImportRosterPage() {
  const { isAdmin } = useAdmin();
  const { multiPack } = useEntrySettings();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RosterImportResult | null>(null);

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([multiPack ? ROSTER_TEMPLATE_MULTI_PACK_CSV : ROSTER_TEMPLATE_CSV], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = ROSTER_TEMPLATE_FILENAME;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await importRacers(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import roster");
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="max-w-xl mt-10 p-4 rounded border border-red-200 bg-red-50 text-sm text-red-700">You are not authorized to import racers.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Import Roster</h1>
        <div className="rounded-xl border border-gray-200 bg-white/70 p-6 shadow-sm space-y-4">
          <p className="text-sm">
            Upload a CSV with this header row, then one racer per line:
          </p>
          <pre className="bg-gray-100 p-2 rounded text-sm">{multiPack ? "name,den,rank,racertype,pack" : "name,den,rank,racertype"}</pre>
          <p className="text-sm text-gray-600">
            Example: <code>{multiPack ? "Jane Doe,,lion,cub,380" : "Jane Doe,5,lion,cub"}</code>. Racer type is cub, sibling or adult.{" "}
            {multiPack
              ? "Every cub needs a rank and a pack; leave the den blank."
              : "Every cub needs a den; once dens are set up on the Competition page, a cub's den must be one of them and a blank rank is filled in from it."}{" "}
            Rows already imported are not skipped, so importing the same file twice creates duplicates.
          </p>
          <button type="button" onClick={downloadTemplate} className="text-blue-700 underline text-sm">
            Download template CSV
          </button>
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="file"
              accept=".csv,text/csv"
              aria-label="Roster CSV file"
              className="block text-sm text-gray-600 file:mr-4 file:cursor-pointer file:rounded-md file:border file:border-gray-300 file:bg-white file:px-4 file:py-2 file:text-sm file:font-medium file:text-gray-700 hover:file:bg-gray-50"
              onChange={e => { setFile(e.target.files?.[0] ?? null); setResult(null); setError(null); }}
            />
            <div>
              <button
                type="submit"
                disabled={!file || busy}
                className="bg-green-600 disabled:opacity-50 text-white px-6 py-2 rounded hover:bg-green-700"
              >
                {busy ? "Importing..." : "Import"}
              </button>
            </div>
          </form>
          {error && <div role="alert" className="text-red-600 font-semibold">{error}</div>}
          {result && (
            <div className="space-y-2" data-testid="import-result">
              <div className="font-semibold text-green-700">Imported {result.success} racer{result.success === 1 ? "" : "s"}.</div>
              {result.failed > 0 && (
                <div>
                  <div className="font-semibold text-red-600">{result.failed} row{result.failed === 1 ? "" : "s"} failed:</div>
                  <ul className="list-disc ml-6 text-sm text-red-700">
                    {result.errors.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
              <Link href="/racers" className="text-blue-700 underline text-sm">View all racers</Link>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
