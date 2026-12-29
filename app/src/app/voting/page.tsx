"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Layout from "@/components/Layout";
import { useAdmin } from "@/hooks/useAdmin";
import { getVotingCategories } from "@/lib/api/competition";
// Import VotingCategory type
import { VotingCategory } from "@/types/VotingCategory";
import type { Car } from "@/lib/api/cars";
import { fetchCarsForAllDivisions } from "@/lib/api/cars";
import { submitVote, getVotes } from "@/lib/api/voting";
import type { VoteSubmission } from "@/types/VoteSubmission";
import CarCard from "@/components/cars/CarCard";
import { state } from "@/lib/utils/state";
import RacerLoginSelect from "@/components/racers/RacerLoginSelect";

function getSessionRacer() {
  const stored = state.getItem("logged_in_racer");
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    return null;
  }
}

export default function VotingPage() {
  const { isAdmin } = useAdmin();
  // The voter is whoever is chosen in the picker below. Held in state so the
  // page reloads that person's votes when someone else takes over the device.
  const [sessionRacer, setSessionRacer] = useState(getSessionRacer);
  const [categories, setCategories] = useState<VotingCategory[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [selected, setSelected] = useState<{ [cat: string]: string | number }>({});
  const [activeCategory, setActiveCategory] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  // True when this racer already has votes on the server. Submitting then
  // replaces them (the API keeps one vote per voter per category).
  const [hasVoted, setHasVoted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSubmitted(false);
    setSelected({});
    setHasVoted(false);
    async function load() {
      try {
        const [catRes, carRes] = await Promise.all([
          getVotingCategories(),
          // Every division's cars are on the ballot: cubs, siblings and adults (#199).
          fetchCarsForAllDivisions()
        ]);
        if (cancelled) return;
        setCategories(catRes || []);
        setCars(carRes);
        if (catRes && catRes.length > 0) setActiveCategory(catRes[0].id);

        // Check for existing votes for this racer
        if (sessionRacer?.id) {
          const votes = await getVotes(sessionRacer.id);
          if (Array.isArray(votes)) {
            // votes: [{ categoryId, carId, ... }]
            const selectedVotes: { [cat: string]: string | number } = {};
            votes.forEach(vote => {
              if (vote.categoryId && vote.carId) {
                selectedVotes[vote.categoryId] = vote.carId;
              }
            });
            setSelected(selectedVotes);
            setHasVoted(votes.length > 0);
          }
        }
      } catch {
        if (!cancelled) setError("Failed to load voting data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [sessionRacer?.id]);

  function handleSelect(category: number, carId: string | number) {
    setSelected(prev => ({ ...prev, [category]: carId }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      // Any registered racer (Cub, sibling or adult) may vote. The voter is the
      // racer chosen in the picker above; never guess one.
      if (!sessionRacer?.id) {
        setError("Choose your name before voting.");
        return;
      }
      const voterId = Number(sessionRacer.id);
      for (const category of categories) {
        const vote: VoteSubmission = {
          carId: Number(selected[category.id]),
          voterId,
          score: 1,
          categoryId: Number(category.id)
        };
        await submitVote(vote);
      }
      setSubmitted(true);
    } catch {
      setError("Failed to submit vote");
    }
  }


  if (loading) return <Layout><div className="text-center text-gray-500">Loading...</div></Layout>;
  if (error) return <Layout><div className="text-center text-red-500">{error}</div></Layout>;
  const allVoted = categories.length > 0 && categories.every(cat => selected[cat.id]);
  const voteLabel = hasVoted ? "Change Vote" : "Submit Vote";
  // Organizers get a way to the tally and People's Choice publishing (#189).
  const organizerLink = isAdmin && (
    <div className="mb-4 text-right">
      <Link href="/voting/results" className="text-blue-600 hover:underline">📊 Voting Results (organizer)</Link>
    </div>
  );
  const howToVote = (
    <div className="text-right">
      <Link href="/help/voting" className="text-blue-600 hover:underline">❓ How to vote</Link>
    </div>
  );
  const voterPicker = <RacerLoginSelect onChange={racer => setSessionRacer(racer)} />;
  if (!sessionRacer?.id) {
    return (
      <Layout>
        {organizerLink}
        {howToVote}
        {voterPicker}
        <div className="text-center text-red-600 text-xl font-bold">Choose your name above before voting.</div>
      </Layout>
    );
  }
  if (submitted) {
    return (
      <Layout>
        {organizerLink}
        {howToVote}
        {voterPicker}
        <div className="text-center text-green-600 text-xl font-bold">Thank you for voting, {sessionRacer.name}! To vote as someone else, choose Change Racer above.</div>
      </Layout>
    );
  }

  return (
    <Layout>
      {organizerLink}
      {howToVote}
      {voterPicker}
      <h1 className="text-3xl font-bold mb-2">Vote for...</h1>
      <p className="mb-6 text-gray-600">
        To vote, click a category below, then click the car you want to vote for in that category. Do this for every category, then click {voteLabel}.{hasVoted && " You have already voted, so your earlier picks are shown. Change any of them and click Change Vote to replace them."}
      </p>
      {/* Category Tabs */}
      <div className="flex gap-4 mb-8">
        {categories.map(category => (
          <button
            key={category.id}
            type="button"
            className={`px-4 py-2 rounded font-semibold border-2 transition-all flex items-center gap-2 ${activeCategory === category.id ? "border-blue-600 bg-blue-50 text-blue-800" : "border-gray-200 bg-white text-gray-700"}`}
            onClick={() => setActiveCategory(category.id)}
          >
            {category.name}
            {selected[category.id] && (
              <span className="ml-2 px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-bold">✓ Car picked</span>
            )}
          </button>
        ))}
      </div>

      {/* Show selected car for each category */}
      {categories.some(cat => selected[cat.id]) && (
        <h2 className="text-lg font-semibold mb-2">Your picks so far <span className="text-sm font-normal text-gray-600">(not final until you click {voteLabel})</span></h2>
      )}
      <div className="mb-8 flex flex-wrap gap-4">
        {categories.map(category => (
          selected[category.id] ? (
            <div key={category.id} className="flex items-center gap-2 border rounded px-3 py-2 bg-blue-50">
              <span className="font-semibold text-blue-700">{category.name}:</span>
              <CarCard car={cars.find(car => car.id === selected[category.id])!} onlyImage={true} />
            </div>
          ) : null
        ))}
      </div>

      {/* Car selection for active category */}
      {activeCategory && (
        <form onSubmit={handleSubmit} className="space-y-8">
          <button
            type="submit"
            className={`bg-blue-600 text-white px-6 py-3 rounded hover:bg-blue-700 text-lg font-bold ${allVoted ? "" : "opacity-50 cursor-not-allowed"}`}
            disabled={!allVoted}
          >
            {voteLabel}
          </button>
          {!allVoted && (
            <p className="text-sm text-gray-600">
              {voteLabel} is available after you pick a car in every category ({categories.filter(cat => selected[cat.id]).length} of {categories.length} done).
            </p>
          )}
          <hr />          
          <div className="mb-8">
            <h2 className="text-xl font-semibold mb-2">Choose a car for {categories.find(cat => cat.id === activeCategory)?.name}</h2>
            {categories.find(cat => cat.id === activeCategory)?.description && (
              <div className="mb-4 text-gray-600 text-sm">
                {categories.find(cat => cat.id === activeCategory)?.description}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {cars.map(car => (
                <div key={car.id} className={`border rounded-lg p-2 ${selected[activeCategory] === car.id ? "border-blue-600 bg-blue-50" : "border-gray-200"}`}>
                  <button type="button" className="w-full" onClick={() => handleSelect(activeCategory, car.id)}>
                    <CarCard car={car} onlyImage={true} />
                  </button>
                </div>
              ))}
            </div>
          </div>

        </form>
      )}
    </Layout>
  );
}
