import { useRefreshKey } from "@/hooks/useRefreshKey";
import React from "react";
import { isLoggedInCar, useLoggedInCarId } from "@/hooks/useLoggedInCarId";
import { RaceResult, RaceType, fetchResults, isIncomplete } from "@/lib/api/races";
import { divisionLabel, stageLabel } from "@/lib/utils/race-labels";
import CarCell from "./CarCell";
import RacerCell from "./RacerCell";
import { runoffNotes } from "@/lib/utils/runoff-notes";
import { inPack } from "@/lib/utils/packs";
import { RankType, RacerType } from "@/lib/api/racers";
import FinalRunoffNotice from "@/components/races/FinalRunoffNotice";
import PublishRoundControl from "./PublishRoundControl";
import { isPublishableStage } from "@/lib/api/publication";
import { useAdmin } from "@/hooks/useAdmin";
interface LeaderboardProps {
  raceType: RaceType;
  rank?: RankType;
  racerType?: RacerType;
  // Organizer screen only: show the Publish button for a semifinal or final (#97).
  showPublishControl?: boolean;
  // Heading; defaults to e.g. "Cub Final", or just "Final" inside a division card.
  title?: string;
  // Inside a DivisionCard (#202): no box of its own, and nothing at all when empty.
  embedded?: boolean;
  // Show only this pack's cars, keeping their places among all packs (#103).
  packFilter?: string;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ raceType, rank, racerType, showPublishControl = false, title, embedded = false, packFilter = "" }) => {
  const [entries, setEntries] = React.useState<RaceResult[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  // Bumped after publishing or unpublishing so the table reloads.
  const [reloadKey, setReloadKey] = React.useState(0);
  const loggedInCarId = useLoggedInCarId();
  const refreshKey = useRefreshKey();
  const { isAdmin } = useAdmin();
  // Semifinal and final totals stay hidden from families until published (#97).
  const gated = isPublishableStage(raceType);
  const publishControl = showPublishControl && isAdmin && gated && racerType ? (
    <PublishRoundControl racerType={racerType} stage={raceType} onChange={() => setReloadKey(k => k + 1)} />
  ) : null;

  const heading = title ?? (embedded ? stageLabel(raceType) : `${divisionLabel(racerType)} ${stageLabel(raceType)}`.trim());
  const Heading = embedded ? "h3" : "h2";
  const headingClass = embedded ? "text-lg font-semibold mb-2" : "text-xl font-bold mb-4";
  const boxClass = embedded
    ? "border-t py-4 first:border-t-0 first:pt-0"
    : "border rounded-lg p-4 bg-white shadow";

  React.useEffect(() => {
    // Refreshes keep the current table up, and a newer request wins.
    let cancelled = false;
    fetchResults(raceType, rank, racerType)
      .then((results) => {
      // The server returns results in order. For the final that order already
      // uses run-offs to break ties, so don't re-sort by score here (#87).
      if (cancelled) return;
      setEntries(results);
      setError(null);
      })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [raceType, rank, racerType, reloadKey, refreshKey]);

  if (loading) return <div>Loading leaderboard...</div>;
  // A failed refresh keeps the last good table.
  if (error && !entries.length) return <div className="text-red-600">{error}</div>;
  if (!entries.length && embedded) return null;
  if (!entries.length) return (
    <div className={boxClass} data-testid={`leaderboard-${raceType}-${racerType}`}>
      <Heading className={headingClass}>{heading}</Heading>
      {/* Final ties need a run-off before places are settled (#87). */}
      {raceType === RaceType.Final && racerType && <FinalRunoffNotice racerType={racerType} />}
      {publishControl}
      <div>
        {gated && !isAdmin
          ? "No results to show yet. Semifinal and final results appear here once the organizer publishes them."
          : "No results available."}
      </div>
    </div>
  );

  // Every entry carries the stage's progress.
  const { stageHeatsRun = 0, stageHeatsTotal = 0 } = entries[0];
  // Worked out from every car, so a pack filter can't hide the other half of a tie.
  const notes = raceType === RaceType.Final ? runoffNotes(entries) : new Map<number, string>();

  return (
    <div className={boxClass} data-testid={`leaderboard-${raceType}-${racerType}`}>
      <Heading className={headingClass}>{heading}</Heading>
      {stageHeatsRun < stageHeatsTotal && (
        <p className="mb-2 text-sm font-medium text-amber-700" data-testid="provisional">
          Provisional: {stageHeatsRun} of {stageHeatsTotal} heats run
        </p>
      )}
      {/* Final ties need a run-off before places are settled (#87). */}
      {raceType === RaceType.Final && racerType && <FinalRunoffNotice racerType={racerType} />}
      {publishControl}
      <table className="min-w-full text-sm">
        <thead>
          <tr className="bg-gray-100">
            <th className="py-2 px-2 text-left">Place</th>
            <th className="py-2 px-2 text-left">Car</th>
            <th className="py-2 px-2 text-left">Racer</th>
            <th className="py-2 px-2 text-left">Score (lower is better)</th>
          </tr>
        </thead>
        <tbody>
            {/* Place is worked out before filtering, so it never renumbers. */}
            {entries.map((entry, idx) => ({ entry, idx })).filter(({ entry }) => inPack(entry, packFilter)).map(({ entry, idx }) => {
            const mine = isLoggedInCar(entry.carId, loggedInCarId);
            const incomplete = isIncomplete(entry);
            return (
              <tr key={entry.carId} className={`border-t${mine ? ' bg-yellow-100 font-bold' : ''}`}>
                <td className="py-2 px-2">{incomplete ? "—" : entry.place ?? idx + 1}</td>
                <CarCell carId={entry.carId} carNumber={entry.carNumber} carName={entry.carName} />
                <RacerCell
                  racerId={entry.racerId}
                  racerName={entry.racerName}
                  racerType={entry.racerType}
                  den={entry.den}
                  rank={entry.racerRank}
                  pack={entry.pack}
                />
                <td className="py-2 px-2">
                  {entry.heatsRun === 0 ? "—" : entry.weightedTotal}
                  {notes.has(entry.carId) && (
                    <span className="ml-2 text-xs text-gray-500">{notes.get(entry.carId)}</span>
                  )}
                  {incomplete && (
                    <span className="ml-2 text-xs text-gray-500">
                      {entry.heatsRun} of {entry.heatsScheduled} heats run
                    </span>
                  )}
                </td>
              </tr>
            );
            })}
        </tbody>
      </table>
      {!entries.some(e => inPack(e, packFilter)) && <p className="mt-2 text-sm text-gray-600">No cars from this pack.</p>}
    </div>
  );
};
