"use client";
import { useEffect, useRef, useState } from "react";
import { Racer, createRacer, updateRacer, searchRacers, RankType, RacerType } from "@/lib/api/racers";
import { CarInput, createCar, fetchCars, updateCar } from "@/lib/api/cars";
import CarForm from "@/components/cars/CarForm";
import Link from "next/link";
import PackField from "@/components/racers/PackField";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import NewScoutFields, { NewScout, emptyNewScout, findSameName, isNewScoutComplete } from "@/components/racers/NewScoutFields";

export default function RegistrationForm({ onRegistered }: { onRegistered?: () => void }) {
  // Role / racer selection state
  const [role, setRole] = useState<RacerType>(RacerType.CUB);
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [scoutResults, setScoutResults] = useState<Racer[]>([]);
  const [selectedScout, setSelectedScout] = useState<Racer | null>(null);
  const [newRacerName, setNewRacerName] = useState("");
  const [newRacerPack, setNewRacerPack] = useState("");
  const { multiPack } = useEntrySettings();
  // Pack for a selected scout who has none yet, saved with the registration (#103).
  const [scoutPack, setScoutPack] = useState("");
  // Walk-in scout who isn't in the database yet (cub role only).
  const [addingNewScout, setAddingNewScout] = useState(false);
  const [newScout, setNewScout] = useState<NewScout>(emptyNewScout());

  // Car state
  const currentYear = new Date().getFullYear();
  const [car, setCar] = useState<CarInput>({
    name: "",
    image: "",
    year: currentYear,
    racerId: "", // will set on submit
    weight: "",
  });
  // Track existing car id if editing
  const [existingCarId, setExistingCarId] = useState<string | null>(null);
  const [carLoading, setCarLoading] = useState(false);
  // True when the form currently holds a car loaded from the server for the selected scout.
  const loadedExistingRef = useRef(false);

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // Remove local image handling; delegated to CarForm

  const emptyCar = (): CarInput => ({ name: "", image: "", year: currentYear, racerId: "", weight: "" });

  // Changing role starts over. Search text alone must not reset the car: the volunteer
  // may already have typed a car name (#115).
  useEffect(() => {
    setSelectedScout(null);
    setAddingNewScout(false);
    setExistingCarId(null);
    loadedExistingRef.current = false;
    setCar(emptyCar());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  // Load scout results as the user types
  useEffect(() => {
    if (role === RacerType.CUB && search.length > 1) {
      setSearching(true);
      searchRacers(search)
        .then(setScoutResults)
        .finally(() => setSearching(false));
    } else {
      setScoutResults([]);
    }
  }, [role, search]);

  // When a scout is selected, attempt to load their existing car.
  // Only an existing car overwrites the form; if none is found, keep whatever was typed
  // while the lookup was running.
  useEffect(() => {
    if (!selectedScout) {
      setExistingCarId(null);
      setCarLoading(false);
      return;
    }
    let cancelled = false;
    setCarLoading(true);
    fetchCars(String(selectedScout.id))
      .then(cars => {
        if (cancelled) return;
        const existing = cars.find(c => c.year === currentYear);
        if (existing) {
          setExistingCarId(existing.id);
          setCar({
            name: existing.name,
            photoUrl: existing.photoUrl,
            year: existing.year,
            racerId: existing.racerId,
            weight: existing.weight,
          });
        } else {
          // A different scout was chosen after one whose car was loaded: clear that car.
          // Otherwise leave typed values alone.
          if (loadedExistingRef.current) setCar(emptyCar());
          setExistingCarId(null);
        }
        loadedExistingRef.current = !!existing;
      })
      .catch(() => {
        if (!cancelled) setExistingCarId(null);
      })
      .finally(() => {
        if (!cancelled) setCarLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedScout, currentYear]);

  // Car changes handled via CarForm onChange


  const needsPack = multiPack && !!selectedScout && !selectedScout.pack;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      let racerId: string;
      // let racerRank: RankType | undefined;
      // let racerType: RacerType | undefined;
      if (role === RacerType.CUB) {
        if (addingNewScout) {
          if (!newScout.name.trim()) throw new Error("Enter a name for the scout");
          if (!isNewScoutComplete(newScout, multiPack)) {
            throw new Error(multiPack ? "Enter a pack for the scout" : "Choose a den for the scout");
          }
          const created = await createRacer({
            name: newScout.name.trim(),
            rank: newScout.rank,
            den: multiPack ? "" : newScout.den.trim(),
            pack: multiPack ? newScout.pack.trim() : undefined,
            racerType: RacerType.CUB,
          });
          racerId = String(created.id);
        } else {
          if (!selectedScout) throw new Error("Please select a scout");
          racerId = String(selectedScout.id);
          if (needsPack) {
            if (!scoutPack.trim()) throw new Error("Enter a pack for the scout");
            await updateRacer(racerId, { name: selectedScout.name, pack: scoutPack.trim() });
          }
        }
        // racerRank = selectedScout.rank || RankType.Lion;
        // racerType = RacerType.CUB;
      } else {
        if (!newRacerName.trim()) throw new Error("Enter a name for the racer");
        const mappedRank = role === RacerType.SIBLING ? RankType.Sibling : RankType.Adult;
        const created = await createRacer({ name: newRacerName.trim(), rank: mappedRank, racerType: role, den: "", pack: multiPack ? newRacerPack.trim() : undefined });
        racerId = String(created.id);
      }
      // Determine create vs update
      if (existingCarId) {
        await updateCar(existingCarId, { ...car, racerId });
      } else {
        await createCar({ ...car, racerId });
      }
      setDone(true);
      onRegistered?.();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Registration failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  const canSubmit = () => {
    if (role === RacerType.CUB) {
      const racerReady = addingNewScout
        ? isNewScoutComplete(newScout, multiPack)
        : !!selectedScout && (!needsPack || !!scoutPack.trim());
      return racerReady && !!car.name;
    }
    return !!newRacerName.trim() && !!car.name;
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <h2 className="text-xl font-bold">Register Racer & Car</h2>
      {error && <div className="text-red-600 font-semibold">{error}</div>}

      {!done && (
        <>
          <div className="grid gap-6 md:grid-cols-2">
          {/* Racer Section */}
          <div className="space-y-4 p-4 border rounded bg-white">
            <h3 className="font-semibold text-lg">Racer Information</h3>
            <div>
              <label className="block text-sm font-bold mb-1">Role</label>
              <div className="flex space-x-4">
                {([RacerType.CUB, RacerType.SIBLING, RacerType.ADULT] as RacerType[]).map(r => (
                  <label key={r} className="inline-flex items-center cursor-pointer">
                    <input
                      type="radio"
                      name="role"
                      value={r}
                      checked={role === r}
                      onChange={() => setRole(r)}
                    />
                    <span className="ml-2 capitalize">{r}</span>
                  </label>
                ))}
              </div>
            </div>

            {role === RacerType.CUB && addingNewScout && (
              <div className="space-y-3">
                <NewScoutFields value={newScout} onChange={setNewScout} idPrefix="reg-new-scout" />
                {findSameName(newScout.name, scoutResults) && (
                  <div role="alert" className="text-sm text-yellow-800 bg-yellow-50 border border-yellow-300 rounded p-2">
                    A scout with this name already exists. Search for them instead of adding a duplicate.
                  </div>
                )}
                <button type="button" className="text-blue-700 underline text-sm" onClick={() => setAddingNewScout(false)}>
                  Back to search
                </button>
              </div>
            )}

            {role === RacerType.CUB && !addingNewScout && (
              <div>
                <label className="block text-sm font-bold mb-1">Search Scout</label>
                <input
                  type="text"
                  className="border p-2 w-full"
                  value={search}
                  onChange={e => { setSearch(e.target.value); setSelectedScout(null); }}
                  placeholder="Type 2+ characters..."
                />
                {searching && <div className="text-gray-500">Searching...</div>}
                {scoutResults.length > 0 && (
                  <ul className="border rounded mt-2 bg-white max-h-48 overflow-auto">
                    {scoutResults.map(s => (
                      <li
                        key={s.id}
                        className={`p-2 cursor-pointer hover:bg-blue-100 ${selectedScout?.id === s.id ? "bg-blue-200" : ""}`}
                        onClick={() => { setSelectedScout(s); setScoutPack(""); }}
                      >
                        {s.name} (Rank: {s.rank as import("@/lib/api/racers").RankType}
                        {multiPack ? `, Pack: ${s.pack ?? "none"}` : s.den ? `, Den: ${s.den}` : ""})
                      </li>
                    ))}
                  </ul>
                )}
                {!selectedScout && (
                  <button
                    type="button"
                    className="mt-2 text-blue-700 underline text-sm"
                    onClick={() => { setAddingNewScout(true); setNewScout({ ...emptyNewScout(), name: search }); }}
                  >
                    Scout not found? Add a new scout
                  </button>
                )}
                {selectedScout && (
                  <div className="mt-3 p-3 bg-gray-50 border rounded text-sm">
                    <div><span className="font-bold">Selected:</span> {selectedScout.name}</div>
                    <div>Rank: {selectedScout.rank}</div>
                    {!multiPack && selectedScout.den && <div>Den: {selectedScout.den}</div>}
                    {multiPack && selectedScout.pack && <div>Pack: {selectedScout.pack}</div>}
                    {needsPack && (
                      <div className="mt-2">
                        <p className="mb-2 text-yellow-800">No pack recorded. Enter it to finish registering.</p>
                        <PackField id="reg-scout-pack" value={scoutPack} onChange={setScoutPack} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {(role === RacerType.SIBLING || role === RacerType.ADULT) && (
              <div>
                <label className="block text-sm font-bold mb-1">Name</label>
                <input
                  type="text"
                  className="border p-2 w-full"
                  value={newRacerName}
                  onChange={e => setNewRacerName(e.target.value)}
                  placeholder="Enter racer name"
                  required
                />
                {multiPack && (
                  <div className="mt-4">
                    <PackField id="reg-pack" value={newRacerPack} onChange={setNewRacerPack} optional />
                  </div>
                )}
              </div>
            )}
            <div className="text-sm pt-2 border-t">
              <Link href="/racers/import" className="text-blue-700 underline">
                Have a whole roster? Import a CSV instead
              </Link>
            </div>
          </div>

          {/* Car Section using CarForm */}
          <div className="p-4 border rounded bg-white">
            <h3 className="font-semibold text-lg mb-4">Car Information</h3>
            {carLoading && <div className="text-sm text-gray-500 mb-2">Looking up existing car...</div>}
            {existingCarId && !carLoading && <div className="text-sm text-blue-700 mb-2">Editing existing car</div>}
            <CarForm
              car={car}
              racer={
                selectedScout || {
                  id: "temp",
                  name: (addingNewScout ? newScout.name : newRacerName) || "New Racer",
                  rank: (role === RacerType.CUB ? (addingNewScout ? newScout.rank : RankType.Lion) : undefined),
                  racerType: role,
                  den: "",
                }
              }
              onChange={setCar}
              hideSubmit
            />
          </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading || !canSubmit()}
              className="bg-green-600 disabled:opacity-50 text-white px-6 py-2 rounded hover:bg-green-700"
            >
              {loading ? "Saving..." : "Complete Registration"}
            </button>
          </div>
        </>
      )}

      {done && (
        <div className="text-green-700 font-semibold">Registration complete!</div>
      )}
    </form>
  );
}
