import React from "react";
import { isLoggedInCar, useLoggedInCarId } from "@/hooks/useLoggedInCarId";
import { RaceType, fetchResults } from "@/lib/api/races";
import CarCell from "./CarCell";
import RacerCell from "./RacerCell";
import { RankType, RacerType } from "@/lib/api/racers";
import FinalRunoffNotice from "@/components/races/FinalRunoffNotice";
import PublishRoundControl from "./PublishRoundControl";
import { isPublishableStage } from "@/lib/api/publication";
import { useAdmin } from "@/hooks/useAdmin";
interface LeaderboardEntry {
  carId: number;
  carName?: string;
  racerId?: number;
  racerName?: string;
  weightedTotal: number;
  place?: number;
}

interface LeaderboardProps {
  raceType: RaceType;
  rank?: RankType;
  racerType?: RacerType;
  // Organizer screen only: show the Publish button for a semifinal or final (#97).
  showPublishControl?: boolean;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ raceType, rank, racerType, showPublishControl = false }) => {
  const [entries, setEntries] = React.useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  // Bumped after publishing or unpublishing so the table reloads.
  const [reloadKey, setReloadKey] = React.useState(0);
  const loggedInCarId = useLoggedInCarId();
  const { isAdmin } = useAdmin();
  // Semifinal and final totals stay hidden from families until published (#97).
  const gated = isPublishableStage(raceType);
  const publishControl = showPublishControl && isAdmin && gated && racerType ? (
    <PublishRoundControl racerType={racerType} stage={raceType} onChange={() => setReloadKey(k => k + 1)} />
  ) : null;

  React.useEffect(() => {
    setLoading(true);
    setError(null);
    fetchResults(raceType, rank, racerType)
      .then((results) => {
      // Assume results is an array of { carId, carName, racerId, racerName, weightedTotal }
      // The server returns results in order. For the final that order already
      // uses run-offs to break ties, so don't re-sort by score here (#87).
      const leaderboardEntries: LeaderboardEntry[] = results
        .map((result) => ({
          carId: result.carId,
          carName: result.carName,
          racerId: result.racerId,
          racerName: result.racerName,
          weightedTotal: result.weightedTotal, // or use another property if needed
          place: result.place,
        }));
      setEntries(leaderboardEntries);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [raceType, rank, racerType, reloadKey]);

  if (loading) return <div>Loading leaderboard...</div>;
  if (error) return <div className="text-red-600">{error}</div>;
  if (!entries.length) return (
   <div className="border rounded-lg p-4 bg-white shadow" data-testid={`leaderboard-${raceType}-${racerType}`}>
      <h2 className="text-xl font-bold mb-4">
        Leaderboard: {RaceType[raceType]} / {racerType}
      </h2>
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

  return (
    <div className="border rounded-lg p-4 bg-white shadow" data-testid={`leaderboard-${raceType}-${racerType}`}>
      <h2 className="text-xl font-bold mb-4">
        Leaderboard: {RaceType[raceType]} / {racerType}
      </h2>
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
            {entries.map((entry, idx) => {
            const mine = isLoggedInCar(entry.carId, loggedInCarId);
            return (
              <tr key={entry.carId} className={`border-t${mine ? ' bg-yellow-100 font-bold' : ''}`}>
                <td className="py-2 px-2">{entry.place ?? idx + 1}</td>
                <CarCell carId={entry.carId} carName={entry.carName} />
                <RacerCell carId={entry.carId} />
                <td className="py-2 px-2">{entry.weightedTotal}</td>
              </tr>
            );
            })}
        </tbody>
      </table>
    </div>
  );
};
