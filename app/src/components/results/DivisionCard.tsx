import React from "react";
import { RacerType } from "@/lib/api/racers";
import { RaceType } from "@/lib/api/races";
import { divisionLabel } from "@/lib/utils/race-labels";
import { Leaderboard } from "./Leaderboard";
import { RunoffLeaderboard } from "./RunoffLeaderboard";

/** One division's standings for every stage, in race order (#202). */
export default function DivisionCard({ racerType, packFilter }: { racerType: RacerType; packFilter?: string }) {
  return (
    <section className="border rounded-lg p-4 bg-white shadow" data-testid={`division-card-${racerType}`}>
      <h2 className="text-2xl font-bold mb-4">{divisionLabel(racerType)} races</h2>
      <div>
        <Leaderboard raceType={RaceType.Preliminary} racerType={racerType} packFilter={packFilter} embedded />
        <Leaderboard raceType={RaceType.Semifinal} racerType={racerType} packFilter={packFilter} embedded />
        <Leaderboard raceType={RaceType.Final} racerType={racerType} packFilter={packFilter} embedded />
        <RunoffLeaderboard racerType={racerType} packFilter={packFilter} />
        {/* Empty stages render nothing, so this shows only when all of them are empty. */}
        <p className="hidden only:block text-gray-600">No results yet.</p>
      </div>
    </section>
  );
}
