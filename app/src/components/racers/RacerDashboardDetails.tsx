"use client";
import { useEffect, useState } from "react";
import { useLoggedInRacer } from "@/hooks/useLoggedInCarId";
import { Car } from "@/lib/api/cars";
import { Racer } from "@/lib/api/racers";
import CarCard from "@/components/cars/CarCard";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { packLabel } from "@/lib/utils/packs";
import CarHeatResults from "@/components/cars/CarHeatResults";

export default function RacerDashboardDetails() {
  const racer = useLoggedInRacer();
  // The key starts each racer fresh, so nothing from the previous one lingers.
  return racer ? <RacerDetails key={racer.id} racer={racer} /> : null;
}

function RacerDetails({ racer }: { racer: Racer }) {
  const { multiPack } = useEntrySettings();
  const [car, setCar] = useState<Car | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadCar() {
      setLoading(true);
      setError(null);
      try {
        const cars = await import("@/lib/api/cars").then(mod => mod.fetchCars(racer.id));
        if (cars && cars.length > 0) {
          setCar(cars[0]);
        } else {
          setCar(null);
        }
      } catch {
        setError("Failed to load car");
        setCar(null);
      } finally {
        setLoading(false);
      }
    }
    loadCar();
  }, [racer.id]);

  return (
    <div className="mb-8" data-testid="racer-details">
      <h2 className="text-xl font-bold mb-2">Racer Details</h2>
      <div className="mb-4 p-4 border rounded bg-white">
        <div><span className="font-bold">Name:</span> {racer.name}</div>
        <div><span className="font-bold">Rank:</span> {racer.rank}</div>
        {multiPack && racer.pack && <div>{packLabel(racer.pack)}</div>}
        {!multiPack && racer.den && <div><span className="font-bold">Den:</span> {racer.den}</div>}
      </div>
      {loading ? (
        <div className="text-gray-500">Loading car...</div>
      ) : error ? (
        <div className="text-red-500">{error}</div>
      ) : car ? (
        <>
          <div className="mb-4">
            <h3 className="font-semibold text-lg mb-2">Car</h3>
            <CarCard car={car} showPack={multiPack} />
          </div>
          <div className="mb-4">
            <h3 className="font-semibold text-lg mb-2">Upcoming & Completed Heats</h3>
            <CarHeatResults car={car} />
          </div>
        </>
      ) : (
        <div className="text-gray-500">No car found for this racer.</div>
      )}
    </div>
  );
}
