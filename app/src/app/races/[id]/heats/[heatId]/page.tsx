"use client";

import { use, useEffect, useMemo, useState } from "react";
import Layout from "@/components/Layout";
import { fetchHeatByRaceHeat, Heat } from "@/lib/api/heats";
import HeatLanesTable from "@/components/heats/HeatLanesTable";

export default function HeatDetailsPage({ params }: { params: Promise<{ id: string; heatId: string }> }) {
  const { id, heatId } = use(params);
  const [heat, setHeat] = useState<Heat | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id || !heatId) return;
    let cancelled = false;
    setHeat(null);
    setError(null);
    fetchHeatByRaceHeat(id, heatId)
      .then((h) => { if (!cancelled) setHeat(h); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load heat"); });
    return () => { cancelled = true; };
  }, [id, heatId]);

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
