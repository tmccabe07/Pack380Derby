"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Layout from "@/components/Layout";
import CarForm from "@/components/cars/CarForm";
import { Car, createCar } from "@/lib/api/cars";
import { fetchRacerById, Racer } from "@/lib/api/racers";
import { useAdmin } from "@/hooks/useAdmin";

// Organizer-only: register a car for a racer who is already in the database (#155).
export default function AddCarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { isAdmin } = useAdmin();
  const [racer, setRacer] = useState<Racer | null>(null);
  const [car, setCar] = useState<Omit<Car, "id">>({
    name: "",
    image: "",
    year: new Date().getFullYear(),
    racerId: id,
    weight: "",
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchRacerById(id)
      .then(r => { if (!ignore) setRacer(r); })
      .catch(err => { if (!ignore) setLoadError(err instanceof Error ? err.message : "Failed to load racer"); });
    return () => { ignore = true; };
  }, [id]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!car.name.trim()) {
      setSaveError("Enter a name for the car.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const created = await createCar({ ...car, name: car.name.trim(), racerId: id });
      router.push(`/cars/${created.id}`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to add car");
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="max-w-xl mt-10 p-4 rounded border border-red-200 bg-red-50 text-sm text-red-700">You are not authorized to add cars.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-2xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Add Car{racer ? ` for ${racer.name}` : ""}</h1>
        <Link href={`/racers/${id}`} className="text-blue-700 underline text-sm">Back to racer</Link>
        {loadError && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-3">{loadError}</div>}
        {racer && (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="p-4 border rounded bg-white">
              <CarForm car={car} racer={racer} onChange={setCar} hideSubmit />
            </div>
            {saveError && <div role="alert" className="text-sm text-red-600">{saveError}</div>}
            <button type="submit" disabled={saving} className="bg-green-600 disabled:opacity-50 text-white px-6 py-2 rounded hover:bg-green-700">
              {saving ? "Saving..." : "Save Car"}
            </button>
          </form>
        )}
      </div>
    </Layout>
  );
}
