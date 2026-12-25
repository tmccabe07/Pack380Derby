"use client";
import { useRefreshKey } from "@/hooks/useRefreshKey";
import React from "react";
import { RacerType } from "@/lib/api/racers";
import { RACE_TYPE_LABELS } from "@/lib/api/races";
import { divisionLabel } from "@/lib/utils/race-labels";
import { fetchPublication, PublishableStage, setRoundPublished } from "@/lib/api/publication";

interface PublishRoundControlProps {
  racerType: RacerType;
  stage: PublishableStage;
  // Called after publishing or unpublishing, so the leaderboard can refresh.
  onChange?: () => void;
}

/**
 * Organizer control for one division's semifinal or final (#97). Until a round
 * is published, families see no totals or places for it.
 */
export default function PublishRoundControl({ racerType, stage, onChange }: PublishRoundControlProps) {
  const [published, setPublished] = React.useState<boolean | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const refreshKey = useRefreshKey();

  React.useEffect(() => {
    let cancelled = false;
    fetchPublication()
      .then(rounds => {
        if (cancelled) return;
        const round = rounds.find(r => r.racerType === racerType && r.stage === stage);
        setPublished(round?.published ?? false);
      })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); });
    return () => { cancelled = true; };
  }, [racerType, stage, refreshKey]);

  async function toggle() {
    if (published === null) return;
    setSaving(true);
    setError(null);
    try {
      const rounds = await setRoundPublished(racerType, stage, !published);
      const round = rounds.find(r => r.racerType === racerType && r.stage === stage);
      setPublished(round?.published ?? !published);
      onChange?.();
    } catch (err) {
      // The server says what to fix, e.g. unscored heats or a run-off to create.
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const label = `${divisionLabel(racerType)} ${RACE_TYPE_LABELS[stage] ?? "round"}`;
  return (
    <div className="mb-3 text-sm" data-testid={`publish-${racerType}-${stage}`}>
      <div className="flex items-center gap-3">
        <span className={published ? "text-green-700 font-semibold" : "text-amber-700 font-semibold"}>
          {published === null ? "…" : published ? "Published: families can see this" : "Provisional: hidden from families"}
        </span>
        <button
          type="button"
          onClick={toggle}
          disabled={saving || published === null}
          className="px-3 py-1 rounded border bg-white hover:bg-gray-50 disabled:opacity-50"
        >
          {published ? `Unpublish ${label}` : `Publish ${label}`}
        </button>
      </div>
      {error && <div className="text-red-600 mt-1" role="alert">{error}</div>}
    </div>
  );
}
