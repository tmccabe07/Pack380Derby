"use client";
import Layout from "@/components/Layout";
import CompetitionConfig from "@/components/competition/CompetitionConfig";
import { useAdmin } from "@/hooks/useAdmin";

export default function CompetitionPage() {
  // Settings can only be changed by organizers (the API returns 403 to
  // participants), so participants who type the address get a message
  // instead of a form they can't use.
  const { isAdmin } = useAdmin();

  return (
    <Layout>
      <div className="max-w-3xl mx-auto mt-10 space-y-6">
        <h1 className="text-3xl font-bold">Competition Management</h1>
        {isAdmin ? (
          <CompetitionConfig />
        ) : (
          <div className="text-center text-red-600">Organizer access required.</div>
        )}
      </div>
    </Layout>
  );
}
