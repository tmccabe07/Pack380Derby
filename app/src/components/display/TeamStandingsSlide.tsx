import React from "react";
import { standingsBasis, TeamStandings } from "@/lib/api/results";
import { ordinal } from "@/lib/display/nowRacing";

/** A projector slide of the cub den or rank standings (#108). */
export default function TeamStandingsSlide({ teams, kind }: { teams: TeamStandings; kind: "dens" | "ranks" }) {
  const rows = teams[kind];
  // Every den is listed, so a big pack needs two columns to fit the screen.
  const twoColumns = rows.length > 8;
  return (
    <div className="h-full flex flex-col items-center" data-testid={`${kind}-slide`}>
      <h2 className="text-[5vh] font-black">Cub {kind === "dens" ? "den" : "rank"} standings</h2>
      <div className="text-[3vh] text-zinc-400 mb-[2vh]">{standingsBasis(teams)} · average position, lower is better</div>
      <ol
        className={`${twoColumns ? "w-[90vw] grid grid-flow-col gap-x-[4vw]" : "w-[60vw]"} text-[3.4vh] leading-snug`}
        style={twoColumns ? { gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` } : undefined}
      >
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[7vw_1fr_auto] gap-[1vw] border-b border-zinc-800 py-[0.5vh]">
            <span className="font-black text-yellow-300">{ordinal(r.place)}</span>
            <span className="truncate font-bold">{r.name}</span>
            <span className="text-zinc-300">
              {r.score.toFixed(1)} ({r.racers} {r.racers === 1 ? "racer" : "racers"})
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
