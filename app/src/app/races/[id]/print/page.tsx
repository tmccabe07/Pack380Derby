"use client";
import { useEffect, useState } from "react";
import { use } from "react";
import { fetchRaceById, fetchRacesByType, fetchHeatsForRace, Race, HeatLane, RaceType, fetchFinalStatus, runoffHeatLabels } from "@/lib/api/races";
import { withEmptyLanes } from "@/lib/api/heats";
import { heatLabel, raceTitle, roundNumber } from "@/lib/utils/race-labels";
import { useUsableLanes } from "@/hooks/useUsableLanes";
import { packLabel } from "@/lib/utils/packs";
// import { useParams } from "next/navigation";

export default function RacePrintPage({ params }: { params: Promise<{ id: string }> }) {
  // Unwrap promised route params (Next.js 15+ provides params as a Promise in client components)
  const { id } = use(params);
  const [race, setRace] = useState<Race | null>(null);
  const [round, setRound] = useState<number | null>(null);
  const [heatsByRank, setHeatsByRank] = useState<Record<string, Record<string, HeatLane[]>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const usableLanes = useUsableLanes();
  const [heatLabels, setHeatLabels] = useState<Record<string, string>>({});

  // A run-off's heats are labelled with the places each one decides (#87).
  useEffect(() => {
    if (race?.raceType !== RaceType.FinalDeadheat || !race.racerType) return;
    let cancelled = false;
    fetchFinalStatus(race.racerType)
      .then(s => { if (!cancelled) setHeatLabels(runoffHeatLabels(Number(race.id), s.runoffHeats)); })
      .catch(() => { /* labels are a helper; leave them off */ });
    return () => { cancelled = true; };
  }, [race]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const r = await fetchRaceById(id);
        if (!r) {
          setRace(null);
          return;
        }
        if (!cancelled) setRace(r);
        fetchRacesByType(r.raceType).then(all => { if (!cancelled) setRound(roundNumber(r, all)); }).catch(() => {});
        try {
          const heats = await fetchHeatsForRace(Number(id));
          if (!cancelled) setHeatsByRank(heats);
        } catch {
          // ignore
        }
      } catch {
        if (!cancelled) setError("Failed to load race");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id]);

  if (loading) return <div className="p-8 text-center">Loading...</div>;
  if (error) return <div className="p-8 text-center text-red-600">{error}</div>;
  if (!race) return <div className="p-8 text-center">Race not found.</div>;

  // The server sends packs only in a multi-pack event (#103).
  const showPack = Object.values(heatsByRank).some(heats => Object.values(heats).some(lanes => lanes.some(l => l.car?.racer?.pack)));

  return (
    <div className="print-bg-white print:text-black p-8" style={{ fontFamily: 'sans-serif' }}>
      <h1 className="text-3xl font-bold mb-4">Heats for Race #{race.id} - {raceTitle(race, round)}</h1>
      {Object.entries(heatsByRank)
        .filter(([, heatsObj]) => Object.keys(heatsObj).length > 0)
        .map(([rank, heatsObj]) => (
          <div key={rank}>
            {Object.entries(heatsObj).map(([heatId, lanes]) => (
              <div
                key={heatId}
                className="mb-12"
                style={{ breakInside: "avoid", pageBreakInside: "avoid" }}
              >
                <h3 className="text-xl font-bold mb-2">{heatLabel(heatId)}{heatLabels[heatId] && ` — ${heatLabels[heatId]}`}</h3>
                <table
                  className="min-w-full border border-gray-400 mb-4"
                  style={{ breakInside: "avoid", pageBreakInside: "avoid" }}
                >
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="py-2 px-4 border-b border-gray-300">Lane</th>
                      <th className="py-2 px-4 border-b border-gray-300">Car ID</th>
                      <th className="py-2 px-4 border-b border-gray-300">Car Name</th>
                      <th className="py-2 px-4 border-b border-gray-300">Racer Name</th>
                      {showPack && <th className="py-2 px-4 border-b border-gray-300">Pack</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {/* Empty lanes are printed too, so whoever stages the cars knows to leave them open (#86). */}
                    {withEmptyLanes(lanes, usableLanes).map(({ lane, entry }) => (
                      <tr key={lane} style={{ breakInside: "avoid", pageBreakInside: "avoid" }}>
                        <td className="py-2 px-4 border-b border-gray-200">{lane}</td>
                        {entry ? (
                          <>
                            <td className="py-2 px-4 border-b border-gray-200">{entry.car?.carNumber ?? entry.carId}</td>
                            <td className="py-2 px-4 border-b border-gray-200">{entry.car?.name || ""}</td>
                            <td className="py-2 px-4 border-b border-gray-200">{entry.car?.racer?.name || ""}</td>
                            {showPack && <td className="py-2 px-4 border-b border-gray-200">{packLabel(entry.car?.racer?.pack)}</td>}
                          </>
                        ) : (
                          <td className="py-2 px-4 border-b border-gray-200 italic" colSpan={showPack ? 4 : 3}>empty</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}
