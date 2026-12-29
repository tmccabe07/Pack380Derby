"use client";
import { useRefreshKey } from "@/hooks/useRefreshKey";
import { useEffect, useState } from "react";
import { fetchBestOfTheRestResults, ResultItem } from "@/lib/api/results";
import { fetchBestOfTheRestPublished, setBestOfTheRestWinner } from "@/lib/api/publication";
import { RankType } from "@/lib/api/racers";
import { inPack, packLabel } from "@/lib/utils/packs";
import PublishBestOfTheRestControl from "./PublishBestOfTheRestControl";

// Best of the Rest is only awarded within the Cub Scout ranks. There is no trophy
// for siblings or adults, and "cub" is a racer type rather than a rank.
const BEST_OF_THE_REST_RANKS: RankType[] = [
  RankType.Lion,
  RankType.Tiger,
  RankType.Wolf,
  RankType.Bear,
  RankType.Webelos,
  RankType.AOL,
];

interface BestOfTheRestSectionProps {
  // Organizer screen: always show the results, with the Publish button.
  // Otherwise the section renders nothing until Best of the Rest is published (#97).
  showPublishControl?: boolean;
  packFilter?: string;
}

export default function BestOfTheRestSection({ showPublishControl = false, packFilter = "" }: BestOfTheRestSectionProps) {
  const [published, setPublished] = useState<boolean | null>(null);
  const [results, setResults] = useState<Record<string, ResultItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [tieError, setTieError] = useState<string | null>(null);
  // Reloads the lists after publishing or unpublishing.
  const [reloadKey, setReloadKey] = useState(0);
  const refreshKey = useRefreshKey();

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const isPublished = await fetchBestOfTheRestPublished().catch(() => null);
        // If we can't tell, leave the screen as it is.
        if (cancelled || isPublished === null) return;
        setPublished(isPublished);
        if (!isPublished && !showPublishControl) return;
        const resultsObj: Record<string, ResultItem[] | null> = {};
        for (const rank of BEST_OF_THE_REST_RANKS) {
          try {
            resultsObj[rank] = await fetchBestOfTheRestResults(rank);
          } catch {
            resultsObj[rank] = null;
          }
        }
        // A rank that failed to load keeps what it had.
        if (!cancelled) {
          setResults(prev => Object.fromEntries(Object.entries(resultsObj).map(([rank, items]) => [rank, items ?? prev[rank] ?? []])));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [reloadKey, showPublishControl, refreshKey]);

  async function chooseWinner(rank: string, carId: number | null) {
    setTieError(null);
    try {
      await setBestOfTheRestWinner(rank, carId);
      setReloadKey(k => k + 1);
    } catch (err) {
      setTieError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!showPublishControl && !published) return null;

  const unresolved = Object.entries(results)
    .filter(([, items]) => items.length > 1 && !items.some(i => i.winner))
    .map(([rank]) => rank);

  return (
    <section data-testid="best-of-the-rest">
      <h2 className="text-2xl font-bold mb-2">Best of the Rest</h2>
      <p className="text-gray-600 mb-4 max-w-3xl">
        Recognizes the best car in each Cub Scout rank that did not make the final top 6,
        so every rank gets a little extra recognition. Cars are ranked by how far they got
        in the race and how well they placed there.
      </p>
      {showPublishControl && <PublishBestOfTheRestControl onChange={() => setReloadKey(k => k + 1)} />}
      {showPublishControl && unresolved.length > 0 && (
        <p className="mb-4 text-sm text-amber-800" data-testid="unresolved-ties">
          Tied: {unresolved.join(", ")}. Choose the car that won each tie before publishing.
        </p>
      )}
      {tieError && <div className="mb-4 text-sm text-red-600" role="alert">{tieError}</div>}
      {loading ? (
        <div>Loading results...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {Object.entries(results).map(([rank, items]) => (
            <div key={rank} className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
              <h3 className="text-2xl font-semibold mb-4">{rank} Results</h3>
              {!items.some(i => inPack(i, packFilter)) ? (
                <div className="text-gray-500">No results.</div>
              ) : (
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="py-2 px-2 text-left">Place</th>
                      <th className="py-2 px-2 text-left">Car</th>
                      <th className="py-2 px-2 text-left">Racer</th>
                      {items.length > 1 && <th className="py-2 px-2 text-left">Tie</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {items.filter(i => inPack(i, packFilter)).map((result: ResultItem, idx: number) => (
                      <tr key={result.carId || idx} className="border-t">
                        <td className="py-2 px-2">{result.place ?? 1}</td>
                        <td className="py-2 px-2">
                          <a href={`/cars/${result.carId}`} className="text-blue-600 hover:underline">
                            {result.carName ? `#${result.carNumber} ${result.carName}` : result.carId}
                          </a>
                        </td>
                        <td className="py-2 px-2">
                          <a href={`/racers/${result.racerId}`} className="text-blue-600 hover:underline">
                            {result.racerName || result.racerId}
                          </a>
                          {result.pack && <span className="ml-2 text-xs text-gray-500">({packLabel(result.pack)})</span>}
                        </td>
                        {items.length > 1 && (
                          <td className="py-2 px-2" data-testid={`tie-${rank}-${result.carId}`}>
                            {result.winner ? <span className="font-semibold text-green-700">Winner</span> : <span className="text-amber-700">Tied</span>}
                            {showPublishControl && (
                              <button
                                type="button"
                                onClick={() => chooseWinner(rank, result.winner ? null : Number(result.carId))}
                                className="ml-2 px-2 py-1 rounded border bg-white hover:bg-gray-50"
                              >
                                {result.winner ? "Clear" : "Choose as winner"}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
