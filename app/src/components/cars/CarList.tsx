"use client"
// components/CarList.tsx
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { fetchCars, deleteCarById, Car} from "@/lib/api/cars";
import { useAdmin } from "@/hooks/useAdmin";
import CarCard from "./CarCard";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { packOptions } from "@/lib/utils/packs";
import RacerFilterBar from "@/components/RacerFilterBar";
import { denOptions, matchesRacerFilters, NO_FILTERS, RacerFilters } from "@/lib/utils/racer-filters";


export default function CarList() {
  const { isAdmin } = useAdmin();
  const { multiPack } = useEntrySettings();
  const [actionError, setActionError] = useState<string | null>(null);
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<RacerFilters>(NO_FILTERS);

  async function loadCars() {
    try {
      const data = await fetchCars();
      setCars(data);
    } catch (err) {
      console.error(err);
      setError('Failed to load cars.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(car: Car) {
    if (!confirm(`Delete ${car.name}? This cannot be undone.\n\nIf the name, photo, weight or number is wrong, cancel and use Edit instead. Deleting the car frees its number #${car.carNumber} for the next car registered.`)) return;
    setActionError(null);
    try {
      if (!(await deleteCarById(car.id))) throw new Error("not deleted");
      setCars((prev) => prev.filter((c) => c.id !== car.id));
    } catch {
      setActionError(`Failed to delete ${car.name}.`);
    }
  }

  useEffect(() => {
    loadCars();
  }, []);

  // A car is filtered by the division, rank and den of its racer.
  const visible = useMemo(() => cars.filter((c) => matchesRacerFilters(c.racer, filters)), [cars, filters]);
  const dens = useMemo(() => denOptions(cars.map((c) => c.racer), filters), [cars, filters]);

  if (loading) {
    return <p className="text-center text-gray-500">Loading cars...</p>;
  }

  if (error) {
    return <p className="text-center text-red-500">{error}</p>;
  }

  if (cars.length === 0) {
    return <p className="text-center text-gray-500">No cars registered yet.</p>;
  }

  return (
    <div className="mt-6">
      <RacerFilterBar filters={filters} onChange={setFilters} dens={dens} packs={multiPack ? packOptions(cars.map((c) => c.racer ?? {})) : undefined} shown={visible.length} total={cars.length} />
      {actionError && <p role="alert" className="mb-2 text-sm text-red-600">{actionError}</p>}
      {visible.length === 0 && <p className="text-center text-gray-500">No cars match these filters.</p>}
      <ul className="space-y-2">
        {visible.map((car) => (
          <li
            key={car.id}
            className="border p-4 rounded shadow-sm hover:shadow-md transition flex items-center justify-between gap-4"
          >
            <div className="flex-1"><CarCard car={car} showPack={multiPack} /></div>
            {/* Outside the card: the card is one big link. */}
            {isAdmin && (
              <div className="flex gap-2 shrink-0">
                <Link
                  href={`/cars/${car.id}/edit`}
                  aria-label={`Edit ${car.name}`}
                  className="px-3 py-1 text-sm rounded border hover:bg-gray-50"
                >
                  Edit
                </Link>
                <button
                  onClick={() => handleDelete(car)}
                  aria-label={`Delete ${car.name}`}
                  className="px-3 py-1 text-sm rounded bg-red-600 text-white hover:bg-red-700"
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
