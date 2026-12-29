"use client";

import { RacerType } from "@/lib/api/racers";
import { packLabel } from "@/lib/utils/packs";
import { changeFilter, hasFilters, NO_FILTERS, ranksForDivision, RacerFilters } from "@/lib/utils/racer-filters";

interface Props {
  filters: RacerFilters;
  onChange: (filters: RacerFilters) => void;
  dens: string[];
  /** Given in a multi-pack event, where it replaces the den dropdown (#103). */
  packs?: string[];
  /** How many items match, shown so a volunteer can see the filter working. */
  shown: number;
  total: number;
}

const select = "border p-2 rounded";

/** Division, rank and den dropdowns shared by the racer and car lists (#94). */
export default function RacerFilterBar({ filters, onChange, dens, packs, shown, total }: Props) {
  const set = (key: keyof RacerFilters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    onChange(changeFilter(filters, key, e.target.value));

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 mb-6" role="group" aria-label="Filters">
      <select aria-label="Division" value={filters.division} onChange={set("division")} className={select}>
        <option value="">All divisions</option>
        {Object.values(RacerType).map((d) => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
      <select aria-label="Rank" value={filters.rank} onChange={set("rank")} className={select}>
        <option value="">All ranks</option>
        {ranksForDivision(filters.division).map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>
      {packs ? (
        <select aria-label="Pack" value={filters.pack ?? ""} onChange={set("pack")} className={select}>
          <option value="">All packs</option>
          {packs.map((p) => (
            <option key={p} value={p}>{packLabel(p)}</option>
          ))}
        </select>
      ) : (
      <select aria-label="Den" value={filters.den} onChange={set("den")} className={select}>
        <option value="">All dens</option>
        {/* Keep a den chosen earlier visible even if a new name search no longer has it. */}
        {filters.den && !dens.includes(filters.den) && <option value={filters.den}>{filters.den}</option>}
        {dens.map((d) => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
      )}
      {hasFilters(filters) && (
        <>
          <span className="text-sm text-gray-600">Showing {shown} of {total}</span>
          <button type="button" onClick={() => onChange(NO_FILTERS)} className="text-sm underline text-blue-700">
            Clear filters
          </button>
        </>
      )}
    </div>
  );
}
