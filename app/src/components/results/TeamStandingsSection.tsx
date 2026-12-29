"use client";
import { useRefreshKey } from "@/hooks/useRefreshKey";
import { useEffect, useState } from "react";
import { fetchTeamStandings, standingsBasis, TeamStanding, TeamStandings } from "@/lib/api/results";
import { logger } from "@/lib/utils/log";

function StandingsTable({ title, label, rows, showRank = false }: { title: string; label: string; rows: TeamStanding[]; showRank?: boolean }) {
  return (
    <div className="border rounded-lg p-4 bg-white shadow" data-testid={`team-standings-${label.toLowerCase()}`}>
      <h3 className="text-xl font-bold mb-4">{title}</h3>
      <table className="min-w-full text-sm">
        <thead>
          <tr className="bg-gray-100">
            <th className="py-2 px-2 text-left">Place</th>
            <th className="py-2 px-2 text-left">{label}</th>
            {showRank && <th className="py-2 px-2 text-left">Rank</th>}
            <th className="py-2 px-2 text-left">Raced</th>
            <th className="py-2 px-2 text-left">Average position</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t">
              <td className="py-2 px-2">{r.place}</td>
              <td className="py-2 px-2">{r.name}</td>
              {showRank && <td className="py-2 px-2">{r.rank}</td>}
              <td className="py-2 px-2">{r.racers} of {r.registered}</td>
              <td className="py-2 px-2">{r.score.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Cub den and rank standings (#108), for the dashboard and /results. Shows
 * nothing until a cub has raced.
 */
export default function TeamStandingsSection({ showDenRank = false }: { showDenRank?: boolean }) {
  const [standings, setStandings] = useState<TeamStandings | null>(null);

  const refreshKey = useRefreshKey();

  useEffect(() => {
    let cancelled = false;
    fetchTeamStandings()
      .then((s) => { if (!cancelled) setStandings(s); })
      .catch((err) => logger.debug("results", "Could not load den standings", err));
    return () => { cancelled = true; };
  }, [refreshKey]);

  if (!standings?.ranks?.length) return null;
  const provisional = !(standings.semifinalIncluded && standings.finalIncluded);

  return (
    <section className="mb-8" data-testid="team-standings">
      <h2 className="text-2xl font-bold mb-2">
        {provisional ? "Provisional " : ""}Cub {standings.dens.length > 0 ? "den and rank" : "rank"} standings
      </h2>
      <p className="text-gray-600 mb-4 max-w-3xl">
        {standingsBasis(standings)}. Each score is the average position in the pack of the
        racers in that {standings.dens.length > 0 ? "den or rank" : "rank"}, so lower is better.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {standings.dens.length > 0 && <StandingsTable title="Den standings" label="Den" rows={standings.dens} showRank={showDenRank} />}
        <StandingsTable title="Rank standings" label="Rank" rows={standings.ranks} />
      </div>
    </section>
  );
}
