"use client";
import Layout from "@/components/Layout";
import { useEffect, useMemo, useState, use } from "react";
import { fetchRaceById, Race, fetchHeatsForRace, HeatLane, RACE_TYPE_LABELS, RaceType, fetchFinalStatus, runoffHeatLabels, deleteRace } from "@/lib/api/races";
import FinalRunoffNotice from "@/components/races/FinalRunoffNotice";
import HeatLanesTable from "@/components/heats/HeatLanesTable";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/hooks/useAdmin";

export default function RaceDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  // Unwrap promised route params (Next.js 15+ provides params as a Promise in client components)
  const { id } = use(params);
  const [race, setRace] = useState<Race | null>(null);
  const [loading, setLoading] = useState(true);
  const [flatHeats, setFlatHeats] = useState<Record<string, HeatLane[]>>({});
  const [error, setError] = useState<string | null>(null);
  // Bumped after a heat is saved so the run-off notice checks the final again (#87).
  const [savedCount, setSavedCount] = useState(0);
  const router = useRouter();
  const { isAdmin } = useAdmin();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [heatLabels, setHeatLabels] = useState<Record<string, string>>({});
  // Built only when the loaded heats change. HeatLanesTable resets to its
  // groups whenever it gets a new array, so a fresh array on every render
  // (e.g. after a save refreshes the run-off notice) would wipe the places
  // just saved, since these groups still hold the results from page load.
  const heatGroups = useMemo(
    () =>
      Object.entries(flatHeats)
        .filter(([, arr]) => Array.isArray(arr))
        .map(([heatId, arr]) => ({ heatId, entries: arr.map(l => ({ ...l })) })),
    [flatHeats]
  );
  const isFinalOrRunoff = race?.raceType === RaceType.Final || race?.raceType === RaceType.FinalDeadheat;

  // A run-off's heats are labelled with the places each one decides (#87).
  useEffect(() => {
    if (race?.raceType !== RaceType.FinalDeadheat || !race.racerType) return;
    let cancelled = false;
    fetchFinalStatus(race.racerType)
      .then(s => { if (!cancelled) setHeatLabels(runoffHeatLabels(Number(race.id), s.runoffHeats)); })
      .catch(() => { /* labels are a helper; leave them off */ });
    return () => { cancelled = true; };
  }, [race]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const r = await fetchRaceById(id);
        if (!r) {
          setRace(null);
          return;
        }
        if (!cancelled) setRace(r);
        try {
          const heatsByRank = await fetchHeatsForRace(Number(id));
          // Flatten all heats from all ranks into a single object by heatId
          const flat: Record<string, HeatLane[]> = {};
          Object.values(heatsByRank).forEach(heatsObj => {
            Object.entries(heatsObj).forEach(([heatId, lanes]) => {
              flat[heatId] = lanes;
            });
          });
          if (!cancelled) setFlatHeats(flat);
        } catch {
          // ignore
        }
      } catch {
        if (!cancelled) setError("Failed to load race");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [id]);

  async function handleDelete() {
    if (!race) return;
    if (!confirm(`Delete race #${race.id} and all of its heats and results? This can't be undone.`)) return;
    setDeleteError(null);
    try {
      await deleteRace(id);
      router.push("/races");
    } catch (e) {
      // e.g. a later stage was built from this race: the message says which.
      setDeleteError(e instanceof Error ? e.message : "Failed to delete race");
    }
  }

  if (loading) return <Layout>Loading...</Layout>;
  if (error) return <Layout><div className="text-red-600">{error}</div></Layout>;
  if (!race) return <Layout>Race not found.</Layout>;

  return (
    <Layout>
      <h1 className="text-3xl font-bold mb-8">Race #{race.id} - {race.racerType} {RACE_TYPE_LABELS[race.raceType] || race.raceType} </h1>

      {isFinalOrRunoff && race.racerType && <FinalRunoffNotice racerType={race.racerType} refreshKey={savedCount} />}

      <HeatLanesTable
        groups={heatGroups}
        raceId={id}
        emptyMessage="No heats for this race."
        heatLabels={heatLabels}
        onHeatSaved={() => setSavedCount(n => n + 1)}
      />
      <div className="mb-6">
        <Link href={`/races/${id}/print`} className="inline-block bg-gray-700 text-white px-4 py-2 rounded hover:bg-gray-800">Print Heat Sheets</Link>
      </div>
      {isAdmin && (
        <div className="mb-6">
          <button onClick={handleDelete} className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700">Delete Race</button>
          {deleteError && <p role="alert" className="mt-2 text-red-600">{deleteError}</p>}
        </div>
      )}
    </Layout>
  );
}
