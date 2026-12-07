"use client";

import { RacerType } from "@/lib/api/racers";
import { ranksForDivision } from "@/lib/utils/racer-filters";
import { changeRacerEdit, RacerEdit } from "@/lib/utils/racer-edit";

/** Name, division, rank and den inputs for editing an existing racer (#94). */
export default function RacerEditFields({ edit, onChange }: { edit: RacerEdit; onChange: (edit: RacerEdit) => void }) {
  const set = <K extends keyof RacerEdit>(key: K, value: RacerEdit[K]) => onChange(changeRacerEdit(edit, key, value));
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="racer-name" className="block text-sm font-bold mb-1">Racer Name</label>
        <input id="racer-name" type="text" className="border p-2 w-full" value={edit.name} onChange={(e) => set("name", e.target.value)} required />
      </div>
      <div>
        <label htmlFor="racer-division" className="block text-sm font-bold mb-1">Division</label>
        <select id="racer-division" className="border p-2 w-full" value={edit.racerType} onChange={(e) => set("racerType", e.target.value as RacerType)}>
          {Object.values(RacerType).map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="racer-rank" className="block text-sm font-bold mb-1">Rank</label>
        <select id="racer-rank" className="border p-2 w-full" value={edit.rank} onChange={(e) => set("rank", e.target.value as RacerEdit["rank"])}>
          {ranksForDivision(edit.racerType).map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>
      {edit.racerType === RacerType.CUB && (
        <div>
          <label htmlFor="racer-den" className="block text-sm font-bold mb-1">Den</label>
          <input id="racer-den" type="text" className="border p-2 w-full" value={edit.den} onChange={(e) => set("den", e.target.value)} />
        </div>
      )}
    </div>
  );
}
