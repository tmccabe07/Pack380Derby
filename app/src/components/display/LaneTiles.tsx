"use client";
import React from "react";
import { withEmptyLanes } from "@/lib/api/heats";
import { DisplayHeat, ordinal, racerLine } from "@/lib/display/nowRacing";

interface LaneTilesProps {
  heat: DisplayHeat;
  usableLanes: number[];
  photos: Map<number, string>;
}

/**
 * One large tile per lane, lane 1 on the left (#90). Lanes without a car show
 * as empty. Once the heat is scored each tile shows the car's place.
 */
export default function LaneTiles({ heat, usableLanes, photos }: LaneTilesProps) {
  const slots = withEmptyLanes(heat.lanes, usableLanes);
  return (
    <div
      className="grid gap-[1.5vw] h-full"
      style={{ gridTemplateColumns: `repeat(${Math.max(slots.length, 1)}, minmax(0, 1fr))` }}
      data-testid="lane-tiles"
    >
      {slots.map(({ lane, entry }) => (
        <div
          key={lane}
          className={`flex flex-col items-center rounded-[1vw] p-[1vw] min-w-0 ${entry ? "bg-zinc-900 border-2 border-zinc-700" : "border-2 border-dashed border-zinc-800"}`}
          data-testid="lane-tile"
        >
          <div className="text-[3vh] font-semibold text-zinc-400">Lane {lane}</div>
          {entry ? (
            <>
              <div className="flex-1 w-full min-h-0 flex items-center justify-center my-[1vh]">
                {photos.get(entry.carId) ? (
                  // Car photos are base64 data URIs, which next/image can't optimise.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photos.get(entry.carId)} alt={entry.carName} className="max-h-full max-w-full object-contain rounded" />
                ) : (
                  <div className="text-[12vh] font-black text-zinc-700">#{entry.carNumber}</div>
                )}
              </div>
              {entry.result ? (
                <div className="text-[7vh] font-black text-yellow-300 leading-none" data-testid="tile-place">{ordinal(entry.result)}</div>
              ) : null}
              <div className="text-[6vh] font-black leading-tight">#{entry.carNumber}</div>
              <div className="text-[3.5vh] font-bold leading-tight text-center truncate w-full">{entry.carName}</div>
              <div className="text-[3.5vh] text-zinc-300 leading-tight text-center truncate w-full">{racerLine(entry.racerName, entry.pack)}</div>
            </>
          ) : (
            <div className="flex-1 flex items-center text-[4vh] italic text-zinc-600">empty</div>
          )}
        </div>
      ))}
    </div>
  );
}
