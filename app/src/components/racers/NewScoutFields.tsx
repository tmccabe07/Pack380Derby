"use client";
import { RankType } from "@/lib/api/racers";
import DenField from "@/components/racers/DenField";
import PackField from "@/components/racers/PackField";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { denForRank } from "@/lib/utils/dens";

export const SCOUT_RANKS: RankType[] = [
  RankType.Lion,
  RankType.Tiger,
  RankType.Wolf,
  RankType.Bear,
  RankType.Webelos,
  RankType.AOL,
];

export interface NewScout {
  name: string;
  rank: RankType;
  den: string;
  pack: string;
}

export const emptyNewScout = (): NewScout => ({ name: "", rank: RankType.Lion, den: "", pack: "" });

/** Whether there is enough to save: a multi-pack event needs the pack, not the den (#103). */
export const isNewScoutComplete = (scout: NewScout, multiPack: boolean) =>
  Boolean(scout.name.trim() && (multiPack ? scout.pack : scout.den).trim());

/** Case-insensitive exact name match, used to warn about a likely duplicate. */
export function findSameName<T extends { name: string }>(name: string, candidates: T[]): T | undefined {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  return candidates.find(c => c.name.trim().toLowerCase() === wanted);
}

/** Name, rank and den (or pack) inputs for a scout who isn't in the database yet. */
export default function NewScoutFields({
  value,
  onChange,
  idPrefix = "new-scout",
}: {
  value: NewScout;
  onChange: (next: NewScout) => void;
  idPrefix?: string;
}) {
  const { dens, multiPack } = useEntrySettings();
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${idPrefix}-name`} className="block text-sm font-bold mb-1">New scout name</label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          className="border p-2 w-full"
          value={value.name}
          onChange={e => onChange({ ...value, name: e.target.value })}
        />
      </div>
      <div className="flex gap-4">
        <div className="flex-1">
          <label htmlFor={`${idPrefix}-rank`} className="block text-sm font-bold mb-1">Rank</label>
          <select
            id={`${idPrefix}-rank`}
            className="border p-2 w-full"
            value={value.rank}
            onChange={e => {
              const rank = e.target.value as RankType;
              onChange({ ...value, rank, den: denForRank(dens, rank, value.den) });
            }}
          >
            {SCOUT_RANKS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          {multiPack ? (
            <PackField id={`${idPrefix}-pack`} value={value.pack} onChange={pack => onChange({ ...value, pack })} />
          ) : (
            <DenField
              id={`${idPrefix}-den`}
              dens={dens}
              rank={value.rank}
              value={value.den}
              onChange={den => onChange({ ...value, den })}
            />
          )}
        </div>
      </div>
    </div>
  );
}
