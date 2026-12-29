"use client";
import { useState } from "react";
import { updateMultiPack } from "@/lib/api/competition";

/** Switches racer entry from dens to packs, for events with several packs (#103). */
export default function MultiPackConfig({ initial }: { initial: boolean }) {
  const [multiPack, setMultiPack] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function change(next: boolean) {
    setSaving(true);
    setError(null);
    try {
      setMultiPack((await updateMultiPack(next)).multiPack);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the multi-pack setting");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
      <h2 className="text-xl font-bold mb-4">Multi-pack event</h2>
      <p className="mb-4 text-sm text-gray-600">
        Turn on when racers come from several packs, such as a district race. Cubs then need a pack instead of a den,
        and the den list below isn&apos;t used.
      </p>
      <label className="inline-flex items-center gap-2">
        <input type="checkbox" checked={multiPack} disabled={saving} onChange={(e) => change(e.target.checked)} />
        Racers come from several packs
      </label>
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}
