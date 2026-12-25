"use client";
import Link from "next/link";
import Layout from "@/components/Layout";
import { useAdmin } from "@/hooks/useAdmin";
import { RacerType } from "@/lib/api/racers";
import { RaceType } from "@/lib/api/races";
import { Leaderboard } from "@/components/results/Leaderboard";
import BestOfTheRestSection from "@/components/results/BestOfTheRestSection";

const DIVISIONS = [RacerType.CUB, RacerType.SIBLING, RacerType.ADULT];

/**
 * Organizer view of the results families can't see yet (#97). Each semifinal,
 * final and Best of the Rest shows its results, whether it's published, and a
 * button to publish it. /results shows families only what's published.
 */
export default function OrganizerResultsPage() {
  // The API refuses unpublished results to participants; this just explains why.
  const { isAdmin } = useAdmin();

  return (
    <Layout>
      <div className="max-w-7xl mx-auto mt-10">
        <h1 className="text-3xl font-bold mb-2">Publish Results</h1>
        {!isAdmin ? (
          <div className="text-center text-red-600">Organizer access required.</div>
        ) : (
          <>
            <p className="text-gray-600 mb-8 max-w-3xl">
              Families see a semifinal, final or Best of the Rest on the{" "}
              <Link href="/results" className="text-blue-600 hover:underline">Results page</Link>{" "}
              only after you publish it here. A round can&apos;t be published while heats are
              unscored or a final run-off is needed.
            </p>
            <p className="mb-8"><Link href="/organizer/announcer" className="text-blue-600 hover:underline">🖨️ Print Announcer Sheet</Link></p>
            {DIVISIONS.map(d => (
              <section key={d} className="mb-10" data-testid={`organizer-results-${d}`}>
                <h2 className="text-2xl font-bold mb-4 capitalize">{d}</h2>
                <div className="mb-6">
                  <Leaderboard raceType={RaceType.Semifinal} racerType={d} title="Semifinal" showPublishControl />
                </div>
                <div className="mb-6">
                  <Leaderboard raceType={RaceType.Final} racerType={d} title="Final" showPublishControl />
                </div>
              </section>
            ))}
            <div className="mb-10">
              <BestOfTheRestSection showPublishControl />
            </div>
            <section>
              <h2 className="text-2xl font-bold mb-2">People&apos;s Choice</h2>
              <p className="text-gray-600">
                Set winners and publish them on the{" "}
                <Link href="/voting/results" className="text-blue-600 hover:underline">Voting Results page</Link>.
              </p>
            </section>
          </>
        )}
      </div>
    </Layout>
  );
}
