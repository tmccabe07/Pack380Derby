"use client";

import { useRefreshKey } from "@/hooks/useRefreshKey";
import { use, useEffect, useMemo, useState } from "react";
import Layout from "@/components/Layout";
import { fetchHeatByRaceHeat, Heat } from "@/lib/api/heats";
import HeatLanesTable from "@/components/heats/HeatLanesTable";

export default function HeatDetailsPage({ params }: { params: Promise<{ id: string; heatId: string }> }) {
  const { id, heatId } = use(params);
  // Remembers which heat was loaded, so another heat's data is never shown for this one.
  const [loaded, setLoaded] = useState<{ key: string; heat: Heat } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const refreshKey = useRefreshKey();
  const key = `${id}-${heatId}`;
  const heat = loaded?.key === key ? loaded.heat : null;
  const error = !heat && failed?.key === key ? failed.message : null;

  useEffect(() => {
    if (!id || !heatId) return;
    let cancelled = false;
    fetchHeatByRaceHeat(id, heatId)
      .then((h) => { if (!cancelled) setLoaded({ key: `${id}-${heatId}`, heat: h }); })
      .catch((err) => { if (!cancelled) setFailed({ key: `${id}-${heatId}`, message: err instanceof Error ? err.message : "Failed to load heat" }); });
    return () => { cancelled = true; };
  }, [id, heatId, refreshKey]);

  // HeatLanesTable starts over whenever it gets a new array, so build it once per heat.
  const groups = useMemo(() => (heat ? [{ heatId: heat.id ?? "", entries: heat.entries }] : []), [heat]);

  if (error) return <Layout><div className="text-red-600">{error}</div></Layout>;
  if (!heat) return <Layout>Loading...</Layout>;

  return (
    <Layout>
      {/* Keyed by race and heat so "Save and next heat" gets a fresh table with the cursor in its first field (#88). */}
      <HeatLanesTable key={`${id}-${heatId}`} raceId={id} groups={groups} saveAndNext />
    </Layout>
  );
}
