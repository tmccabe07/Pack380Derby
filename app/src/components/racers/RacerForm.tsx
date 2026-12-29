"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { Racer, searchRacers, RankType, RacerType } from "@/lib/api/racers";
import PackField from "@/components/racers/PackField";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import NewScoutFields, { NewScout, emptyNewScout, findSameName, isNewScoutComplete } from "@/components/racers/NewScoutFields";

type RoleType = "scout" | "sibling" | "adult";

interface RacerFormProps {
  onSubmit: (racer: Racer) => void;
  /** Server error from the last save attempt, shown above the button. */
  error?: string | null;
}

export default function RacerForm({ onSubmit, error }: RacerFormProps) {
  const [role, setRole] = useState<RoleType>("scout");
  const [newScout, setNewScout] = useState<NewScout>(emptyNewScout());
  const [otherName, setOtherName] = useState("");
  const [otherPack, setOtherPack] = useState("");
  const { multiPack } = useEntrySettings();
  const [search, setSearch] = useState("");
  const [scoutResults, setScoutResults] = useState<Racer[]>([]);
  const [selectedScout, setSelectedScout] = useState<Racer | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (role === "scout" && search.length > 1) {
      setSearching(true);
      searchRacers(search)
        .then(setScoutResults)
        .catch(() => setScoutResults([]))
        .finally(() => setSearching(false));
    } else {
      setScoutResults([]);
    }
  }, [search, role]);

  // Warn (don't block) when the new name matches a scout already in the search results.
  const sameName = role === "scout" ? findSameName(newScout.name, scoutResults) : undefined;

  function canSave() {
    if (role === "scout") return !selectedScout && isNewScoutComplete(newScout, multiPack);
    return !!otherName.trim();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSave()) return;
    if (role === "scout") {
      onSubmit({
        name: newScout.name.trim(),
        rank: newScout.rank,
        den: multiPack ? "" : newScout.den.trim(),
        pack: multiPack ? newScout.pack.trim() : undefined,
        racerType: RacerType.CUB,
      });
    } else {
      onSubmit({
        name: otherName.trim(),
        rank: role === "sibling" ? RankType.Sibling : RankType.Adult,
        den: "",
        pack: multiPack ? otherPack.trim() : undefined,
        racerType: role === "sibling" ? RacerType.SIBLING : RacerType.ADULT,
      });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-bold mb-1">Role</label>
        <div className="flex space-x-4">
          {(["scout", "sibling", "adult"] as RoleType[]).map(r => (
            <label key={r} className="inline-flex items-center">
              <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} />
              <span className="ml-2 capitalize">{r}</span>
            </label>
          ))}
        </div>
      </div>

      {role === "scout" && (
        <div className="space-y-6">
          <div>
            <label htmlFor="scout-search" className="block text-sm font-bold mb-1">Search Scout Name</label>
            <input
              id="scout-search"
              type="text"
              className="border p-2 w-full"
              value={search}
              onChange={e => { setSearch(e.target.value); setSelectedScout(null); }}
              placeholder="Type to search existing scouts..."
            />
            {searching && <div className="text-gray-500">Searching...</div>}
            {scoutResults.length > 0 && (
              <ul className="border rounded mt-2 bg-white">
                {scoutResults.map(s => (
                  <li key={s.id} className={`p-2 cursor-pointer hover:bg-blue-100 ${selectedScout?.id === s.id ? "bg-blue-200" : ""}`}
                    onClick={() => setSelectedScout(s)}>
                    {s.name} (Rank: {s.rank}, {multiPack ? `Pack: ${s.pack ?? "none"}` : `Den: ${s.den}`})
                  </li>
                ))}
              </ul>
            )}
            {selectedScout && (
              <div className="mt-4 p-3 bg-yellow-50 border border-yellow-300 rounded text-sm">
                <div className="font-bold">{selectedScout.name} is already registered.</div>
                <div>Rank: {selectedScout.rank}, {multiPack ? `Pack: ${selectedScout.pack ?? "none"}` : `Den: ${selectedScout.den}`}</div>
                <Link href={`/racers/${selectedScout.id}`} className="text-blue-700 underline">
                  Go to {selectedScout.name}&apos;s page
                </Link>
              </div>
            )}
          </div>

          {!selectedScout && (
            <div className="border-t pt-4">
              <NewScoutFields value={newScout} onChange={setNewScout} />
              {sameName && (
                <div role="alert" className="mt-3 text-sm text-yellow-800 bg-yellow-50 border border-yellow-300 rounded p-2">
                  A scout named {sameName.name} already exists.{" "}
                  <Link href={`/racers/${sameName.id}`} className="underline">View them</Link> before saving a duplicate.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {(role === "sibling" || role === "adult") && (
        <div>
          <label htmlFor="name" className="block text-sm font-bold mb-1">Name</label>
          <input
            id="name"
            type="text"
            className="border p-2 w-full"
            value={otherName}
            onChange={e => setOtherName(e.target.value)}
            required
          />
          {multiPack && (
            <div className="mt-4">
              <PackField id="pack" value={otherPack} onChange={setOtherPack} optional />
            </div>
          )}
        </div>
      )}

      {error && <div role="alert" className="text-red-600 font-semibold">{error}</div>}

      <button
        name="save"
        type="submit"
        disabled={!canSave()}
        className="bg-green-600 disabled:opacity-50 text-white px-6 py-2 rounded hover:bg-green-700"
      >
        Save Racer
      </button>
    </form>
  );
}
