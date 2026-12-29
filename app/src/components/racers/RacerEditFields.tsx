"use client";

import { RacerType } from "@/lib/api/racers";
import { ranksForDivision } from "@/lib/utils/racer-filters";
import { changeRacerEdit, RacerEdit } from "@/lib/utils/racer-edit";
import DenField from "@/components/racers/DenField";
import PackField from "@/components/racers/PackField";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { denForRank } from "@/lib/utils/dens";

/** Name, division, rank and den (or pack) inputs for editing an existing racer (#94). */
export default function RacerEditFields({ edit, onChange }: { edit: RacerEdit; onChange: (edit: RacerEdit) => void }) {
  const { dens, multiPack } = useEntrySettings();
  const set = <K extends keyof RacerEdit>(key: K, value: RacerEdit[K]) => {
    const next = changeRacerEdit(edit, key, value);
    // A new rank or division can't keep the old rank's den.
    // In a multi-pack event the den isn't used, so whatever is stored is kept.
    if (!multiPack && (key === "rank" || key === "racerType")) next.den = denForRank(dens, next.rank, next.den);
    onChange(next);
  };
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
      {multiPack && (
        <PackField id="racer-pack" value={edit.pack} onChange={(pack) => set("pack", pack)} optional={edit.racerType !== RacerType.CUB} />
      )}
      {!multiPack && edit.racerType === RacerType.CUB && (
        <DenField id="racer-den" dens={dens} rank={edit.rank} value={edit.den} onChange={(den) => set("den", den)} />
      )}
    </div>
  );
}
