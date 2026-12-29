"use client";
import { useRefreshKey } from "@/hooks/useRefreshKey";
import Layout from "@/components/Layout";
import { useEffect, useState } from "react";
import { RacerType } from "@/lib/api/racers";
import { RaceType } from "@/lib/api/races";
import { fetchBestOfTheRestPublished, fetchPublication, RoundPublication } from "@/lib/api/publication";
import { Leaderboard } from "@/components/results/Leaderboard";
import BestOfTheRestSection from "@/components/results/BestOfTheRestSection";
import PeoplesChoiceSection from "@/components/voting/PeoplesChoiceSection";
import TeamStandingsSection from "@/components/results/TeamStandingsSection";
import PackFilter from "@/components/results/PackFilter";

const DIVISIONS = [RacerType.CUB, RacerType.SIBLING, RacerType.ADULT];

/**
 * What families see (#97): only the finals, Best of the Rest and People's
 * Choice winners the organizer has published. Organizers see the same page, as
 * a preview, and publish from /organizer/results.
 */
export default function ResultsPage() {
  const [rounds, setRounds] = useState<RoundPublication[] | null>(null);
  const [bestPublished, setBestPublished] = useState(false);
  const [pack, setPack] = useState("");

  const refreshKey = useRefreshKey();

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchPublication(), fetchBestOfTheRestPublished()])
      .then(([r, b]) => {
        if (cancelled) return;
        setRounds(r);
        setBestPublished(b);
      })
      // Nothing is shown if we can't tell what's published.
      .catch(() => { if (!cancelled) setRounds(prev => prev ?? []); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const publishedFinals = DIVISIONS.filter(d =>
    rounds?.some(r => r.racerType === d && r.stage === RaceType.Final && r.published),
  );

  return (
    <Layout>
      <div className="max-w-7xl mx-auto mt-10">
        <h1 className="text-3xl font-bold mb-8">Race Results</h1>
        {rounds !== null && publishedFinals.length === 0 && !bestPublished && (
          <p className="text-gray-600 mb-8">Race results will be posted here once the organizer publishes them.</p>
        )}
        {(publishedFinals.length > 0 || bestPublished) && <PackFilter value={pack} onChange={setPack} />}
        {publishedFinals.map(d => (
          <div key={d} className="mb-8">
            <Leaderboard raceType={RaceType.Final} racerType={d} packFilter={pack} />
          </div>
        ))}
        <div className="mb-8">
          <BestOfTheRestSection packFilter={pack} />
        </div>
        {/* Den and rank standings, once the cub final is published (#108). */}
        {publishedFinals.includes(RacerType.CUB) && (
          <div className="mt-12">
            <TeamStandingsSection />
          </div>
        )}
        {/* After the race results (#189). */}
        <div className="mt-12">
          <PeoplesChoiceSection />
        </div>
      </div>
    </Layout>
  );
}
