"use client";
import { useEffect, useState } from "react";
import { fetchBestOfTheRestResults, ResultItem } from "@/lib/api/results";
import { fetchBestOfTheRestPublished } from "@/lib/api/publication";
import { RankType } from "@/lib/api/racers";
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
}

export default function BestOfTheRestSection({ showPublishControl = false }: BestOfTheRestSectionProps) {
  const [published, setPublished] = useState<boolean | null>(null);
  const [results, setResults] = useState<Record<string, ResultItem[]>>({});
  const [loading, setLoading] = useState(true);
  // Reloads the lists after publishing or unpublishing.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const isPublished = await fetchBestOfTheRestPublished().catch(() => false);
        if (cancelled) return;
        setPublished(isPublished);
        if (!isPublished && !showPublishControl) return;
        const resultsObj: Record<string, ResultItem[]> = {};
        for (const rank of BEST_OF_THE_REST_RANKS) {
          try {
            resultsObj[rank] = await fetchBestOfTheRestResults(rank);
          } catch {
            resultsObj[rank] = [];
          }
        }
        if (!cancelled) setResults(resultsObj);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [reloadKey, showPublishControl]);

  if (!showPublishControl && !published) return null;

  return (
    <section data-testid="best-of-the-rest">
      <h2 className="text-2xl font-bold mb-2">Best of the Rest</h2>
      <p className="text-gray-600 mb-4 max-w-3xl">
        Recognizes the best car in each Cub Scout rank that did not make the final top 6,
        so every rank gets a little extra recognition. Cars are ranked by how far they got
        in the race and how well they placed there.
      </p>
      {showPublishControl && <PublishBestOfTheRestControl onChange={() => setReloadKey(k => k + 1)} />}
      {loading ? (
        <div>Loading results...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {Object.entries(results).map(([rank, items]) => (
            <div key={rank} className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
              <h3 className="text-2xl font-semibold mb-4">{rank} Results</h3>
              {items.length === 0 ? (
                <div className="text-gray-500">No results.</div>
              ) : (
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="py-2 px-2 text-left">Place</th>
                      <th className="py-2 px-2 text-left">Car</th>
                      <th className="py-2 px-2 text-left">Racer</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((result: ResultItem, idx: number) => (
                      <tr key={result.carId || idx} className="border-t">
                        <td className="py-2 px-2">{result.place ?? idx + 1}</td>
                        <td className="py-2 px-2">
                          <a href={`/cars/${result.carId}`} className="text-blue-600 hover:underline">
                            {result.car?.name || result.carId}
                          </a>
                        </td>
                        <td className="py-2 px-2">
                          <a href={`/racers/${result.racerId}`} className="text-blue-600 hover:underline">
                            {result.car?.racer?.name || result.racerId}
                          </a>
                        </td>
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
