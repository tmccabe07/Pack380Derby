"use client";
import { RankType } from "@/lib/api/racers";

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
}

export const emptyNewScout = (): NewScout => ({ name: "", rank: RankType.Lion, den: "" });

/** Case-insensitive exact name match, used to warn about a likely duplicate. */
export function findSameName<T extends { name: string }>(name: string, candidates: T[]): T | undefined {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  return candidates.find(c => c.name.trim().toLowerCase() === wanted);
}

/** Name, rank and den inputs for a scout who isn't in the database yet. */
export default function NewScoutFields({
  value,
  onChange,
  idPrefix = "new-scout",
}: {
  value: NewScout;
  onChange: (next: NewScout) => void;
  idPrefix?: string;
}) {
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
            onChange={e => onChange({ ...value, rank: e.target.value as RankType })}
          >
            {SCOUT_RANKS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <label htmlFor={`${idPrefix}-den`} className="block text-sm font-bold mb-1">Den</label>
          <input
            id={`${idPrefix}-den`}
            type="text"
            className="border p-2 w-full"
            value={value.den}
            onChange={e => onChange({ ...value, den: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
