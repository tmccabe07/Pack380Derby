"use client";
import React from "react";
import { useRouter } from "next/navigation";
import { RacerType } from "@/lib/api/racers";
import { createRace, fetchFinalStatus, FinalStatus, placesLabel, RaceType } from "@/lib/api/races";
import { useAdmin } from "@/hooks/useAdmin";

interface FinalRunoffNoticeProps {
  racerType: RacerType;
  // Change this to fetch the status again, e.g. after a heat is saved.
  refreshKey?: number;
}

/**
 * Tells organizers when a division's final has ties that need a run-off,
 * which cars are tied for which places, and lets them create the run-off in
 * one click (#87). Shows nothing when there's nothing to do.
 */
export default function FinalRunoffNotice({ racerType, refreshKey }: FinalRunoffNoticeProps) {
  const { isAdmin } = useAdmin();
  const router = useRouter();
  const [status, setStatus] = React.useState<FinalStatus | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetchFinalStatus(racerType)
      .then(s => { if (!cancelled) setStatus(s); })
      // The notice is a helper; if the status can't be loaded, show nothing.
      .catch(() => { if (!cancelled) setStatus(null); });
    return () => { cancelled = true; };
  }, [racerType, refreshKey]);

  async function handleCreate() {
    setCreating(true);
    setError(null);
    try {
      // Asking for the final again creates the run-off (decision 0012).
      // numLanes and groupByRank are required by createRace's type but the
      // server ignores them and uses the competition's lane settings.
      const race = await createRace({ numLanes: 6, raceType: RaceType.Final, racerType, groupByRank: false });
      router.push(`/races/${race.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCreating(false);
    }
  }

  if (!status) return null;

  if (status.nextStep === "score-runoff") {
    return (
      <div className="mb-4 rounded border border-blue-300 bg-blue-50 p-3 text-sm" data-testid="final-runoff-notice">
        The {racerType} final run-off isn&apos;t fully scored yet. Places in the final are settled once every run-off heat is scored.
      </div>
    );
  }

  if (status.nextStep !== "create-runoff") return null;

  return (
    <div className="mb-4 rounded border border-amber-400 bg-amber-50 p-3 text-sm" role="alert" data-testid="final-runoff-notice">
      <div className="font-bold mb-1">The {racerType} final has ties. A run-off is needed.</div>
      <ul className="list-disc pl-5 mb-2">
        {status.ties.map(tie => (
          <li key={tie.fromPlace}>
            Tied for {placesLabel(tie.fromPlace, tie.toPlace)}:{" "}
            {tie.cars.map(c => (c.racerName ? `${c.carName} (${c.racerName})` : c.carName)).join(", ")}
          </li>
        ))}
      </ul>
      {isAdmin && (
        <button
          onClick={handleCreate}
          disabled={creating}
          className="bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700 disabled:opacity-50"
        >
          {creating ? "Creating..." : "Create run-off"}
        </button>
      )}
      {error && <div className="text-red-600 mt-2">{error}</div>}
    </div>
  );
}
