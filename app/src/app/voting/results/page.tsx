"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Layout from "@/components/Layout";
import CategoryResultsCard from "@/components/voting/CategoryResultsCard";
import { fetchCars, Car } from "@/lib/api/cars";
import { CategoryResult, getVotingResults } from "@/lib/api/voting";
import { useAdmin } from "@/hooks/useAdmin";

export default function VotingAdminPage() {
  // Vote totals are organizer only; the API returns 403 to participants.
  const { isAdmin } = useAdmin();
  const [results, setResults] = useState<CategoryResult[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [res, allCars] = await Promise.all([getVotingResults(), fetchCars()]);
      setResults(res);
      setCars(allCars);
      setError(null);
    } catch {
      setError("Failed to load voting results");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Skip the requests for non-organizers: they would only get 403s.
    if (isAdmin) void load();
  }, [isAdmin, load]);

  if (!isAdmin) return <Layout><div className="text-center text-red-600">Organizer access required.</div></Layout>;
  if (loading) return <Layout><div className="text-center text-gray-500">Loading...</div></Layout>;
  if (error) return <Layout><div className="text-center text-red-500">{error}</div></Layout>;

  return (
    <Layout>
      <h1 className="text-3xl font-bold mb-2">Voting Results</h1>
      <p className="text-gray-600 mb-6 max-w-3xl">
        Only you can see this page. A category&apos;s winner shows under &quot;People&apos;s Choice&quot; on the
        Results page once you publish it. Overriding a winner replaces the vote count; remove the override to go back.
      </p>
      <p className="mb-6"><Link href="/organizer/announcer" className="text-blue-600 hover:underline">🖨️ Print Announcer Sheet</Link></p>
      {results.length === 0 && <p className="text-gray-500">No voting categories yet.</p>}
      {results.map((result) => (
        <CategoryResultsCard key={result.categoryId} result={result} cars={cars} onChanged={load} />
      ))}
    </Layout>
  );
}
