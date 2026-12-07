"use client";
import React from "react";
import { RacerType } from "@/lib/api/racers";
import {
  fetchFinalStatus,
  fetchHeatsForRace,
  fetchRacesByType,
  groupRunoffResults,
  HeatLane,
  RaceType,
  RunoffHeatResults,
} from "@/lib/api/races";
import { formatPlace } from "@/lib/api/heats";
import { state } from "@/lib/utils/state";
import CarCell from "./CarCell";
import RacerCell from "./RacerCell";

/**
 * A division's final run-off results (#87). Each run-off heat is shown on its
 * own with the places it decides, because every heat has its own winner: a
 * single 1-to-N ranking across heats would mean nothing.
 */
export const RunoffLeaderboard: React.FC<{ racerType: RacerType }> = ({ racerType }) => {
  const [groups, setGroups] = React.useState<RunoffHeatResults[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        // The round endpoint returns 404 when there are no run-offs at all.
        const races = (await fetchRacesByType(RaceType.FinalDeadheat).catch(() => []))
          .filter(r => r.racerType === racerType);
        if (races.length === 0) {
          if (!cancelled) setGroups([]);
          return;
        }
        const [status, ...heatsByRace] = await Promise.all([
          fetchFinalStatus(racerType),
          ...races.map(r => fetchHeatsForRace(Number(r.id))),
        ]);
        // fetchHeatsForRace groups by rank then heat; flatten back to lanes.
        const lanes: HeatLane[] = heatsByRace.flatMap(byRank =>
          Object.values(byRank).flatMap(byHeat => Object.values(byHeat).flat())
        );
        if (!cancelled) setGroups(groupRunoffResults(lanes, status.runoffHeats));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [racerType]);

  const title = `Leaderboard: Final Run-off / ${racerType}`;
  if (loading) return <div>Loading run-off...</div>;
  if (error) return <div className="text-red-600">{error}</div>;
  if (!groups.length) return (
    <div className="border rounded-lg p-4 bg-white shadow" data-testid="runoff-leaderboard">
      <h2 className="text-xl font-bold mb-4">{title}</h2>
      <div>No run-off.</div>
    </div>
  );

  const loggedInCarId = state.getItem("logged_in_carId");
  return (
    <div className="border rounded-lg p-4 bg-white shadow" data-testid="runoff-leaderboard">
      <h2 className="text-xl font-bold mb-4">{title}</h2>
      <table className="min-w-full text-sm">
        <thead>
          <tr className="bg-gray-100">
            <th className="py-2 px-2 text-left">Run-off for</th>
            <th className="py-2 px-2 text-left">Car</th>
            <th className="py-2 px-2 text-left">Racer</th>
            <th className="py-2 px-2 text-left">Place in heat</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(group =>
            group.lanes.map((lane, idx) => {
              const isLoggedInCar = loggedInCarId && String(lane.carId) === String(loggedInCarId);
              return (
                <tr
                  key={`${group.raceId}-${group.heatId}-${lane.carId}`}
                  className={`${idx === 0 ? "border-t-2 border-gray-300" : "border-t"}${isLoggedInCar ? " bg-yellow-100 font-bold" : ""}`}
                >
                  {idx === 0 && (
                    <td className="py-2 px-2 align-top" rowSpan={group.lanes.length}>
                      {group.label.replace(/^Run-off for /, "")}
                    </td>
                  )}
                  <CarCell carId={lane.carId} carName={lane.car?.name} />
                  <RacerCell carId={lane.carId} />
                  <td className="py-2 px-2">{formatPlace(lane.result)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
};
