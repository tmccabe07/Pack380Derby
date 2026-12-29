"use client"

import { useEffect, useMemo, useState, useRef, memo } from "react";
import { fetchRacers, Racer, searchRacers } from "@/lib/api/racers";
import RacerCard from "@/components/racers/RacerCard";
import { RankType } from "@/lib/api/racers";
import RacerFilterBar from "@/components/RacerFilterBar";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { usePackOptions } from "@/hooks/usePackOptions";
import { denOptions, matchesRacerFilters, NO_FILTERS, RacerFilters } from "@/lib/utils/racer-filters";

// Parent component: only input re-renders; results handled by child
export default function RacerList() {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<RacerFilters>(NO_FILTERS);
  const [counts, setCounts] = useState({ shown: 0, total: 0, dens: [] as string[] });

  const { multiPack } = useEntrySettings();
  const packs = usePackOptions();

  function handleSearch(e: React.ChangeEvent<HTMLInputElement>) {
    setSearch(e.target.value);
  }

  return (
    <div className="mt-6">
      <h2 className="text-2xl font-bold mb-4 text-center">Planned Racers</h2>
      <div className="flex justify-center mb-6">
        <input
          type="text"
          value={search}
          onChange={handleSearch}
          placeholder="Search racers by name..."
          className="border p-2 rounded w-64"
        />
      </div>
      <RacerFilterBar filters={filters} onChange={setFilters} dens={counts.dens} packs={multiPack ? packs : undefined} shown={counts.shown} total={counts.total} />
      <RacerResults search={search} filters={filters} multiPack={multiPack} onCounts={setCounts} />
    </div>
  );
}

// Child component: handles fetching & debounced searching
const RacerResults = memo(function RacerResults({
  search,
  filters,
  multiPack,
  onCounts,
}: {
  search: string;
  filters: RacerFilters;
  multiPack: boolean;
  onCounts: (c: { shown: number; total: number; dens: string[] }) => void;
}) {
  const [racers, setRacers] = useState<Racer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function loadRacers() {
    setLoading(true);
    try {
      const data = await fetchRacers();
      setRacers(data);
    } catch {
      setError('Failed to load Racers.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRacers();
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        if (search.trim().length === 0) {
          await loadRacers();
        } else {
          const results = await searchRacers(search);
          setRacers(results);
        }
      } catch {
        setError("Failed to search Racers.");
      } finally {
        setSearching(false);
      }
    }, 300);
  }, [search]);

  // Filters apply to whatever the name search returned, in the browser.
  const visible = useMemo(() => racers.filter((r) => matchesRacerFilters(r, filters)), [racers, filters]);
  const dens = useMemo(() => denOptions(racers, filters), [racers, filters]);
  useEffect(() => {
    onCounts({ shown: visible.length, total: racers.length, dens });
  }, [visible.length, racers.length, dens, onCounts]);

  if (loading || searching) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-gray-200/60 bg-white/50 backdrop-blur-sm p-5 shadow-sm animate-pulse flex flex-col gap-4">
            <div className="h-5 w-40 bg-gray-200 rounded" />
            <div className="flex flex-wrap gap-4">
              <div className="h-4 w-16 bg-gray-200 rounded" />
              <div className="h-4 w-20 bg-gray-200 rounded" />
              <div className="h-4 w-14 bg-gray-200 rounded" />
            </div>
            <div className="flex gap-3 mt-2">
              <div className="h-8 w-20 bg-gray-200 rounded" />
              <div className="h-8 w-20 bg-gray-100 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return <p className="text-center text-red-500">{error}</p>;
  }

  return visible.length === 0 ? (
    <p className="text-center text-gray-500">No Racers found.</p>
  ) : (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
      {visible.map((racer) => (
        <RacerCard
          key={racer.id}
          racer={{
            ...racer,
            rank: racer.rank ?? RankType.Lion,
            den: racer.den ?? "",
          }}
          showPack={multiPack}
        />
      ))}
    </div>
  );
});
