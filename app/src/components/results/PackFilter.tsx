"use client";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { usePackOptions } from "@/hooks/usePackOptions";
import { packLabel } from "@/lib/utils/packs";

/** Narrows the results tables to one pack (#103). Shown only in a multi-pack event. */
export default function PackFilter({ value, onChange }: { value: string; onChange: (pack: string) => void }) {
  const { multiPack } = useEntrySettings();
  const packs = usePackOptions();
  if (!multiPack) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <label htmlFor="pack-filter" className="font-bold">Show pack</label>
      <select id="pack-filter" className="border p-2 rounded" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All packs</option>
        {packs.map((p) => (
          <option key={p} value={p}>{packLabel(p)}</option>
        ))}
      </select>
      {value && <span className="text-sm text-gray-600">Places are still those among all packs.</span>}
    </div>
  );
}
