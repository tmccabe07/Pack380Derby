"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { RACE_TYPE_LABELS, RaceType, createableRaceTypes, type LaneMode } from "@/lib/api/races";
import { RacerType } from "@/lib/api/racers";
import { getCompetitionConfig } from "@/lib/api/competition";

const raceTypeOptions = createableRaceTypes.map(value => ({
  value,
  label: RACE_TYPE_LABELS[value]
}));

export interface NewRace {
  raceType: RaceType;
  racerType: RacerType;
  // Preliminary only (#98).
  laneMode?: LaneMode;
  rounds?: number;
}

export default function RaceForm({ onCreate }: { onCreate: (race: NewRace) => void }) {
  const [raceType, setRaceType] = useState<RaceType>(createableRaceTypes[0]);
  const [racerType, setRacerType] = useState<RacerType>(RacerType.CUB);
  // Lane rotation with 3 rounds is the default (#98); random keeps the old single shuffled race.
  const [laneMode, setLaneMode] = useState<LaneMode>("rotation");
  const [rounds, setRounds] = useState(3);
  const isPreliminary = raceType === RaceType.Preliminary;
  const rotation = isPreliminary && laneMode === "rotation";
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
    onCreate(isPreliminary ? { raceType, racerType, laneMode, ...(rotation ? { rounds } : {}) } : { raceType, racerType });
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
      {isPreliminary && (
        <>
          <div>
            <label className="block font-bold mb-1" htmlFor="lane-mode">Lane assignment</label>
            <select id="lane-mode" value={laneMode} onChange={e => setLaneMode(e.target.value as LaneMode)} className="border p-2 w-full">
              <option value="rotation">Lane rotation (each car runs a different lane every round)</option>
              <option value="random">Random (one shuffled round)</option>
            </select>
          </div>
          {rotation && (
            <div>
              <label className="block font-bold mb-1" htmlFor="rounds">Rounds per car</label>
              <input id="rounds" type="number" min={1} max={12} value={rounds}
                onChange={e => setRounds(Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
                className="border p-2 w-full" />
              <p className="text-sm text-gray-600 mt-1">
                All rounds are created at once. Once rounds exceed the lane count, some lane repeats are unavoidable and are spread evenly.
              </p>
            </div>
          )}
        </>
      )}
      <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">Create Race</button>
    </form>
  );
}
