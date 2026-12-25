"use client";
import { useRefreshKey } from "@/hooks/useRefreshKey";
import React from "react";
import { fetchBestOfTheRestPublished, setBestOfTheRestPublished } from "@/lib/api/publication";

interface Props {
  // Called after publishing or unpublishing, so the page can reload the results.
  onChange?: (published: boolean) => void;
}

/** Organizer control for Best of the Rest (#97). Hidden from families until published. */
export default function PublishBestOfTheRestControl({ onChange }: Props) {
  const [published, setPublished] = React.useState<boolean | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const refreshKey = useRefreshKey();

  React.useEffect(() => {
    let cancelled = false;
    fetchBestOfTheRestPublished()
      .then(p => { if (!cancelled) setPublished(p); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  async function toggle() {
    if (published === null) return;
    setSaving(true);
    setError(null);
    try {
      const next = await setBestOfTheRestPublished(!published);
      setPublished(next);
      onChange?.(next);
    } catch (err) {
      // The server says what to fix, e.g. unscored heats or a run-off to create.
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mb-4 text-sm" data-testid="publish-best-of-the-rest">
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
          {published ? "Unpublish Best of the Rest" : "Publish Best of the Rest"}
        </button>
      </div>
      {error && <div className="text-red-600 mt-1" role="alert">{error}</div>}
    </div>
  );
}
