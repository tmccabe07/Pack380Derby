"use client";
import Layout from "@/components/Layout";
import { useEffect, useState } from "react";
import { fetchBestOfTheRestResults, ResultItem } from "@/lib/api/results";
import { RankType, RacerType } from "@/lib/api/racers";
import { RaceType } from "@/lib/api/races";
import { Leaderboard } from "@/components/results/Leaderboard";
import PeoplesChoiceSection from "@/components/voting/PeoplesChoiceSection";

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

export default function ResultsPage() {

  const [results, setResults] = useState<Record<string, ResultItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const ranks = BEST_OF_THE_REST_RANKS;
        const resultsObj: Record<string, ResultItem[]> = {};
        for (const rank of ranks) {
          try {
            const res = await fetchBestOfTheRestResults(rank);
            resultsObj[rank] = res;
          } catch {
            resultsObj[rank] = [];
          }
        }
        if (!cancelled) setResults(resultsObj);
      } catch (err) {
        if (!cancelled) {
          console.error("Error fetching results:", err);
          setError("Failed to fetch results");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return (
    <Layout>
      <div className="max-w-7xl mx-auto mt-10">
        <h1 className="text-3xl font-bold mb-8">Race Results</h1>
          <div className="mb-8">
            <Leaderboard raceType={RaceType.Final} racerType={RacerType.CUB} />
          </div>

          <div className="mb-8">
            <Leaderboard raceType={RaceType.Final} racerType={RacerType.SIBLING} />            
          </div>

          <div className="mb-8">
            <Leaderboard raceType={RaceType.Final} racerType={RacerType.ADULT} />            
          </div>
        {loading && <div>Loading results...</div>}
        {error && <div className="text-red-600">{error}</div>}
        <h2 className="text-2xl font-bold mb-2">Best of the Rest</h2>
        <p className="text-gray-600 mb-8 max-w-3xl">
          Recognizes the best car in each Cub Scout rank that did not make the final top 6,
          so every rank gets a little extra recognition. Cars are ranked by how far they got
          in the race and how well they placed there.
        </p>
        {!loading && !error && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                    

            {Object.entries(results).map(([rank, items]) => (
              <div key={rank} className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
                <h2 className="text-2xl font-semibold mb-4">{rank} Results</h2>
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
                            <a
                              href={`/cars/${result.carId}`}
                              className="text-blue-600 hover:underline"
                            >
                              {result.car?.name || result.carId}
                            </a>
                          </td>
                          <td className="py-2 px-2">
                            <a
                              href={`/racers/${result.racerId}`}
                              className="text-blue-600 hover:underline"
                            >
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
        {/* After Best of the Rest, which closes the race results (#189). */}
        <div className="mt-12">
          <PeoplesChoiceSection />
        </div>
      </div>
    </Layout>
  );
}
