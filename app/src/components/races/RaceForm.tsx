"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RACE_TYPE_LABELS, RaceType, createableRaceTypes } from "@/lib/api/races";
import { RacerType } from "@/lib/api/racers";
import { getCompetitionConfig } from "@/lib/api/competition";

const raceTypeOptions = createableRaceTypes.map(value => ({
  value,
  label: RACE_TYPE_LABELS[value]
}));

export interface NewRace {
  raceType: RaceType;
  racerType: RacerType;
}

export default function RaceForm({ onCreate }: { onCreate: (race: NewRace) => void }) {
  const [raceType, setRaceType] = useState<RaceType>(createableRaceTypes[0]);
  const [racerType, setRacerType] = useState<RacerType>(RacerType.CUB);
  // Heat size comes from the competition config, not this form. Shown read-only;
  // if it can't be loaded the line is simply left out so creating a race still works.
  const [usableLanes, setUsableLanes] = useState<number[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getCompetitionConfig()
      .then(config => { if (!cancelled) setUsableLanes(config.usableLanes ?? null); })
      .catch(() => { if (!cancelled) setUsableLanes(null); });
    return () => { cancelled = true; };
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onCreate({ raceType, racerType });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {usableLanes && usableLanes.length > 0 && (
        <div className="text-sm text-gray-700" data-testid="usable-lanes">
          Usable lanes: <span className="font-mono">{usableLanes.join(", ")}</span> (heats of up to {usableLanes.length} cars).{" "}
          <Link href="/competition" className="text-blue-600 underline">Change in competition settings</Link>
        </div>
      )}
      <div>
        <label className="block font-bold mb-1">Create Race type</label>
        <select data-testid="race-type-select" value={raceType} onChange={e => setRaceType(Number(e.target.value))} className="border p-2 w-full">
          {raceTypeOptions.map((rt: { value: number; label: string }) => (
            <option key={rt.value} value={rt.value}>{rt.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block font-bold mb-1">Racer Type</label>
        <select data-testid="racer-type-select" value={racerType} onChange={e => setRacerType(e.target.value as RacerType)} className="border p-2 w-full">
          {Object.values(RacerType).map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>
      <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">Create Race</button>
    </form>
  );
}
