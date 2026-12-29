"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/hooks/useAdmin";
import { RacerType, RankType } from "@/lib/api/racers";
import { RaceType, fetchResults } from "@/lib/api/races";
import { fetchBestOfTheRestResults } from "@/lib/api/results";
import { fetchCarById } from "@/lib/api/cars";
import { fetchBestOfTheRestPublished, fetchPublication, RoundPublication } from "@/lib/api/publication";
import { getVotingResults } from "@/lib/api/voting";
import {
  AnnouncedCar, AwardStatus, FinalPlaceLine, announcedName, bestOfTheRestStatus, finalPlaceLines, peoplesChoiceStatus,
} from "@/lib/announcer";
import { useEntrySettings } from "@/hooks/useEntrySettings";

const DIVISIONS = [RacerType.CUB, RacerType.SIBLING, RacerType.ADULT];
const RANKS = [RankType.Lion, RankType.Tiger, RankType.Wolf, RankType.Bear, RankType.Webelos, RankType.AOL];

interface Sheet {
  finals: Record<string, FinalPlaceLine[]>;
  finalPublished: Record<string, boolean>;
  best: Record<string, AwardStatus>;
  bestPublished: boolean;
  peoples: { name: string; status: AwardStatus }[];
}

async function racerOf(carId: number, multiPack: boolean): Promise<{ racerName: string; pack?: string | null }> {
  const car = await fetchCarById(String(carId)).catch(() => null);
  return { racerName: car?.racer?.name ?? "", ...(multiPack && { pack: car?.racer?.pack }) };
}

async function withRacerNames(status: AwardStatus, scores: { carId: number; carName?: string }[], multiPack: boolean): Promise<AwardStatus> {
  const fill = async (c: AnnouncedCar): Promise<AnnouncedCar> => {
    const score = scores.find(s => (s.carName ?? String(s.carId)) === c.carName);
    return score ? { ...c, ...(await racerOf(score.carId, multiPack)) } : c;
  };
  if (status.kind === "winner") return { kind: "winner", car: await fill(status.car) };
  if (status.kind === "tied") return { kind: "tied", cars: await Promise.all(status.cars.map(fill)) };
  return status;
}

function awardText(s: AwardStatus) {
  if (s.kind === "winner") return announcedName(s.car);
  if (s.kind === "tied") return `TIED, settle before announcing: ${s.cars.map(c => c.carName).join(", ")}`;
  return "No result yet";
}

/**
 * Printable announcer sheet (#97). Reads the same endpoints as /results and
 * /organizer/results, so the names match what families will see. Unlike
 * /results it also shows rounds not yet published, labelled provisional.
 */
export default function AnnouncerSheetPage() {
  const { isAdmin } = useAdmin();
  const { multiPack } = useEntrySettings();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const rounds: RoundPublication[] = await fetchPublication();
        const finals: Sheet["finals"] = {};
        const finalPublished: Sheet["finalPublished"] = {};
        for (const d of DIVISIONS) {
          finals[d] = finalPlaceLines(await fetchResults(RaceType.Final, undefined, d));
          finalPublished[d] = rounds.some(r => r.racerType === d && r.stage === RaceType.Final && r.published);
        }
        const best: Sheet["best"] = {};
        for (const rank of RANKS) {
          best[rank] = bestOfTheRestStatus(await fetchBestOfTheRestResults(rank).catch(() => []));
        }
        const bestPublished = await fetchBestOfTheRestPublished().catch(() => false);
        // Vote scores have no racer names, so look them up for the same "Car (Racer)" lines.
        const peoples = await Promise.all((await getVotingResults().catch(() => [])).map(async c => ({
          name: c.name, status: await withRacerNames(peoplesChoiceStatus(c), c.scores, multiPack),
        })));
        if (!cancelled) setSheet({ finals, finalPublished, best, bestPublished, peoples });
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { cancelled = true; };
  }, [isAdmin, multiPack]);

  if (!isAdmin) return <div className="p-8 text-center text-red-600">Organizer access required.</div>;
  if (error) return <div className="p-8 text-center text-red-600">{error}</div>;
  if (!sheet) return <div className="p-8 text-center">Loading...</div>;

  return (
    <div className="print-bg-white print:text-black p-8" style={{ fontFamily: "sans-serif" }}>
      <div className="print:hidden mb-4 flex gap-4">
        <button type="button" onClick={() => window.print()} className="bg-gray-700 text-white px-4 py-2 rounded hover:bg-gray-800">
          Print
        </button>
        <Link href="/organizer/results" className="px-4 py-2 text-blue-600 hover:underline">Back to Publish Results</Link>
      </div>
      <h1 className="text-3xl font-bold mb-6">Announcer Sheet</h1>

      {DIVISIONS.map(d => (
        <section key={d} className="mb-6" style={{ breakInside: "avoid" }} data-testid={`announcer-final-${d}`}>
          <h2 className="text-xl font-bold capitalize">
            {d} final {sheet.finalPublished[d] ? "" : "(provisional, not published)"}
          </h2>
          {sheet.finals[d].length === 0 ? <p>No final results yet.</p> : (
            <ol className="list-none">
              {sheet.finals[d].map(l => (
                <li key={l.carName + l.place}>
                  {l.place}. {announcedName(l)}{l.tied ? " TIED, needs a run-off" : ""}
                </li>
              ))}
            </ol>
          )}
        </section>
      ))}

      <section className="mb-6" style={{ breakInside: "avoid" }} data-testid="announcer-best">
        <h2 className="text-xl font-bold">Best of the Rest {sheet.bestPublished ? "" : "(provisional, not published)"}</h2>
        <ul className="list-none">
          {RANKS.map(r => <li key={r}>{r}: {awardText(sheet.best[r])}</li>)}
        </ul>
      </section>

      <section style={{ breakInside: "avoid" }} data-testid="announcer-peoples">
        <h2 className="text-xl font-bold">People&apos;s Choice</h2>
        {sheet.peoples.length === 0 ? <p>No categories.</p> : (
          <ul className="list-none">
            {sheet.peoples.map(p => <li key={p.name}>{p.name}: {awardText(p.status)}</li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
