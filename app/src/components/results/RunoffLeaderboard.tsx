"use client";
import { useRefreshKey } from "@/hooks/useRefreshKey";
import React from "react";
import { RacerType } from "@/lib/api/racers";
import {
  fetchFinalStatus,
  fetchHeatsForRace,
  fetchRacesByType,
  fetchResults,
  RaceResult,
  groupRunoffResults,
  HeatLane,
  RaceType,
  RunoffHeatResults,
} from "@/lib/api/races";
import { formatPlace } from "@/lib/api/heats";
import { isLoggedInCar, useLoggedInCarId } from "@/hooks/useLoggedInCarId";
import CarCell from "./CarCell";
import RacerCell from "./RacerCell";
import { inPack } from "@/lib/utils/packs";

/**
 * A division's final run-off results (#87), shown inside its DivisionCard. Each run-off heat is shown on its
 * own with the places it decides, because every heat has its own winner: a
 * single 1-to-N ranking across heats would mean nothing.
 */
export const RunoffLeaderboard: React.FC<{ racerType: RacerType; packFilter?: string }> = ({ racerType, packFilter = "" }) => {
  const [groups, setGroups] = React.useState<RunoffHeatResults[]>([]);
  // Den and rank come from the final, which every run-off car raced in.
  const [finalists, setFinalists] = React.useState<Map<number, RaceResult>>(new Map());
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const loggedInCarId = useLoggedInCarId();
  const refreshKey = useRefreshKey();

  React.useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        // The round endpoint returns 404 when there are no run-offs at all.
        const races = (await fetchRacesByType(RaceType.FinalDeadheat).catch((err) => {
          // A lost connection is not "no run-offs": keep what's shown.
          if (err instanceof TypeError) throw err;
          return [];
        }))
          .filter(r => r.racerType === racerType);
        if (races.length === 0) {
          if (!cancelled) {
            setGroups([]);
            setError(null);
          }
          return;
        }
        const [status, final, ...heatsByRace] = await Promise.all([
          fetchFinalStatus(racerType),
          // Empty for families until the final is published; names still show.
          fetchResults(RaceType.Final, undefined, racerType).catch((): RaceResult[] => []),
          ...races.map(r => fetchHeatsForRace(Number(r.id))),
        ]);
        // fetchHeatsForRace groups by rank then heat; flatten back to lanes.
        const lanes: HeatLane[] = heatsByRace.flatMap(byRank =>
          Object.values(byRank).flatMap(byHeat => Object.values(byHeat).flat())
        );
        if (cancelled) return;
        setFinalists(new Map(final.map(r => [r.carId, r])));
        setGroups(groupRunoffResults(lanes, status.runoffHeats));
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [racerType, refreshKey]);

  // Most divisions have no run-off, so show nothing until there is one (#202).
  if (loading) return null;
  if (error && !groups.length) return <div className="text-red-600">{error}</div>;
  if (!groups.length) return null;
  const shown = groups
    .map(group => ({ ...group, lanes: group.lanes.filter(l => inPack({ pack: l.car?.racer?.pack }, packFilter)) }))
    .filter(group => group.lanes.length > 0);
  if (!shown.length) return null;

  return (
    <div className="border-t py-4 first:border-t-0 first:pt-0" data-testid="runoff-leaderboard">
      <h3 className="text-lg font-semibold mb-2">Final Run-off</h3>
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
          {shown.map(group =>
            group.lanes.map((lane, idx) => {
              const mine = isLoggedInCar(lane.carId, loggedInCarId);
              return (
                <tr
                  key={`${group.raceId}-${group.heatId}-${lane.carId}`}
                  className={`${idx === 0 ? "border-t-2 border-gray-300" : "border-t"}${mine ? " bg-yellow-100 font-bold" : ""}`}
                >
                  {idx === 0 && (
                    <td className="py-2 px-2 align-top" rowSpan={group.lanes.length}>
                      {group.label.replace(/^Run-off for /, "")}
                    </td>
                  )}
                  <CarCell carId={lane.carId} carNumber={lane.car?.carNumber} carName={lane.car?.name} />
                  <RacerCell
                    racerId={lane.car?.racerId}
                    racerName={lane.car?.racer?.name}
                    racerType={racerType}
                    den={finalists.get(lane.carId)?.den}
                    rank={finalists.get(lane.carId)?.racerRank}
                    pack={lane.car?.racer?.pack}
                  />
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
