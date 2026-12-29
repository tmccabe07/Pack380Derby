"use client";
import RacerEditFields from "@/components/racers/RacerEditFields";
import { RacerEdit, racerEditProblem, racerUpdateBody, toRacerEdit } from "@/lib/utils/racer-edit";
import { fetchRacerById, updateRacer } from "@/lib/api/racers";
import { useRouter } from "next/navigation";
import { useEffect, useState, use } from "react";
import Layout from "@/components/Layout";
import { useAdmin } from "@/hooks/useAdmin";
import { useEntrySettings } from "@/hooks/useEntrySettings";

export default function EditRacerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { isAdmin } = useAdmin();
  const { multiPack } = useEntrySettings();
  const [edit, setEdit] = useState<RacerEdit | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const r = await fetchRacerById(id);
        if (!ignore) setEdit(toRacerEdit(r));
      } catch {
        if (!ignore) setError("Failed to load racer");
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, [id]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !edit) return;
    const problem = racerEditProblem(edit, multiPack);
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateRacer(id, racerUpdateBody(edit));
      router.push(`/racers/${id}`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to update racer");
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="max-w-xl mt-10 p-4 rounded border border-red-200 bg-red-50 text-sm text-red-700">You are not authorized to edit racers.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Edit Racer</h1>
        <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
          {loading && (
            <div className="animate-pulse h-32 rounded bg-gradient-to-r from-gray-100 via-gray-50 to-gray-100" />
          )}
          {error && (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-3">{error}</div>
          )}
          {!loading && !error && edit && (
            <form onSubmit={handleSave} className="space-y-4">
              <RacerEditFields edit={edit} onChange={setEdit} />
              {saveError && <div role="alert" className="text-sm text-red-600">{saveError}</div>}
              <button type="submit" disabled={saving} className="bg-green-600 disabled:opacity-50 text-white px-6 py-2 rounded hover:bg-green-700">
                {saving ? "Saving..." : "Save Racer"}
              </button>
            </form>
          )}
        </div>
      </div>
    </Layout>
  );
}