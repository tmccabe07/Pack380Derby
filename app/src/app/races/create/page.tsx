"use client";
import Layout from "@/components/Layout";
import RaceForm from "@/components/races/RaceForm";
import { createRace } from "@/lib/api/races";
import type { NewRace } from "@/components/races/RaceForm";
import { useRouter } from "next/navigation";
import { useAdmin } from "@/hooks/useAdmin";

export default function CreateRacePage() {
  const router = useRouter();
  const { isAdmin } = useAdmin();

  async function handleCreateRace(race: NewRace) {
    try {
      // Lanes come from the competition config on the server, so only the
      // race type, racer type and (preliminary) lane mode are sent (#161, #98).
      const created = await createRace(race);
      // Rotation creates every round at once; open the list so all are visible.
      if (race.rounds && race.rounds > 1) {
        alert(`Created ${race.rounds} preliminary rounds.`);
        router.push("/races");
      } else {
        router.push(`/races/${created.id}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      alert(`Failed to create race: ${message}`);
    }
  }

  if (!isAdmin) {
    return (
      <Layout>
        <div className="max-w-xl mt-10 p-4 rounded border border-red-200 bg-red-50 text-sm text-red-700">You are not authorized to create races.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Create Race</h1>
        <div className="rounded-xl border border-gray-200 bg-white/70 backdrop-blur p-6 shadow-sm">
          <RaceForm onCreate={handleCreateRace} />
        </div>
      </div>
    </Layout>
  );
}
