"use client"
// components/CarList.tsx
import { useEffect, useMemo, useState } from "react";
import { fetchCars, Car} from "@/lib/api/cars";
import CarCard from "./CarCard";
import RacerFilterBar from "@/components/RacerFilterBar";
import { denOptions, matchesRacerFilters, NO_FILTERS, RacerFilters } from "@/lib/utils/racer-filters";


export default function CarList() {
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
      <RacerFilterBar filters={filters} onChange={setFilters} dens={dens} shown={visible.length} total={cars.length} />
      {visible.length === 0 && <p className="text-center text-gray-500">No cars match these filters.</p>}
      <ul className="space-y-2">
        {visible.map((car) => (
          <li
            key={car.id}
            className="border p-4 rounded shadow-sm hover:shadow-md transition"
          >
            <CarCard car={car} />
          </li>
        ))}
      </ul>
    </div>
  );
}
