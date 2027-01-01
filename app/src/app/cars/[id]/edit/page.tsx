"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Layout from "@/components/Layout";
import CarForm from "@/components/cars/CarForm";
import RacerEditFields from "@/components/racers/RacerEditFields";
import { Car, CarInput, fetchCarById, updateCar } from "@/lib/api/cars";
import { updateRacer } from "@/lib/api/racers";
import { RacerEdit, racerEditProblem, racerUpdateBody, toRacerEdit } from "@/lib/utils/racer-edit";
import { useAdmin } from "@/hooks/useAdmin";
import { useEntrySettings } from "@/hooks/useEntrySettings";

// Organizer-only form for correcting a registration: the car's name, weight
// and photo, and the racer's name, division, rank and den (#94).
export default function EditRegistrationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { isAdmin } = useAdmin();
  const { multiPack } = useEntrySettings();
  const [car, setCar] = useState<(Omit<Car, "weight"> & Pick<CarInput, "weight">) | null>(null);
  const [racerEdit, setRacerEdit] = useState<RacerEdit | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const found = await fetchCarById(id);
        if (ignore) return;
        if (!found || !found.racer) {
          setError("Car not found");
          return;
        }
        setCar(found);
        setRacerEdit(toRacerEdit(found.racer));
      } catch {
        if (!ignore) setError("Failed to load car");
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, [id]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!car || !racerEdit) return;
    const problem = racerEditProblem(racerEdit, multiPack) ?? (car.name.trim() ? null : "Enter a name for the car.");
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      // The racer first. If the car then fails, the message says so and the
      // racer change is already saved.
      await updateRacer(car.racerId, racerUpdateBody(racerEdit));
      try {
        await updateCar(car.id, { name: car.name.trim(), weight: car.weight, image: car.image, thumbnail: car.thumbnail, year: car.year, racerId: car.racerId, carNumber: car.carNumber });
      } catch (err) {
        throw new Error(`The racer was saved, but the car wasn't: ${err instanceof Error ? err.message : "update failed"}`);
      }
      router.push(`/cars/${car.id}`);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="max-w-xl mt-10 p-4 rounded border border-red-200 bg-red-50 text-sm text-red-700">You are not authorized to edit registrations.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-4xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Edit Registration</h1>
        {loading && <div className="animate-pulse h-32 rounded bg-gray-100" />}
        {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-3">{error}</div>}
        {!loading && !error && car && racerEdit && (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="p-4 border rounded bg-white">
                <h2 className="font-semibold text-lg mb-4">Racer</h2>
                <RacerEditFields edit={racerEdit} onChange={setRacerEdit} />
              </div>
              <div className="p-4 border rounded bg-white">
                <h2 className="font-semibold text-lg mb-4">Car</h2>
                <CarForm
                  car={car}
                  racer={car.racer!}
                  onChange={(c) => setCar({ ...car, ...c })}
                  hideSubmit
                  hideRacerSummary
                  showCarNumber
                />
              </div>
            </div>
            {saveError && <div role="alert" className="text-sm text-red-600">{saveError}</div>}
            <button type="submit" disabled={saving} className="bg-green-600 disabled:opacity-50 text-white px-6 py-2 rounded hover:bg-green-700">
              {saving ? "Saving..." : "Save Registration"}
            </button>
          </form>
        )}
      </div>
    </Layout>
  );
}
