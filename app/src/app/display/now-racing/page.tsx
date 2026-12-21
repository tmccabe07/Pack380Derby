"use client";

import BetweenRounds from "@/components/display/BetweenRounds";
import HeatStrip from "@/components/display/HeatStrip";
import LaneTiles from "@/components/display/LaneTiles";
import { useCarPhotos } from "@/hooks/useCarPhotos";
import { useNowRacing } from "@/hooks/useNowRacing";
import { useUsableLanes } from "@/hooks/useUsableLanes";
import { displayMode, heatTitle } from "@/lib/display/nowRacing";

/**
 * Projector display (#90): the heat on the track in big lane tiles, the last
 * heat's places and the heat on deck along the bottom. Follows the server's
 * current-heat pointer (#88), so nobody needs to touch the display machine.
 * No sidebar or navigation; sized in viewport units for 720p and 1080p.
 */
export default function NowRacingDisplayPage() {
  const { current, last, flash, onDeck, hasNext } = useNowRacing();
  const usableLanes = useUsableLanes();
  const mode = displayMode({ current: current ?? null, flashing: !!flash, hasNext });
  const tilesHeat = mode === "flash" ? flash : current;
  const photos = useCarPhotos(tilesHeat?.lanes.map((l) => l.carId) ?? []);

  return (
    <main className="h-screen w-screen overflow-hidden bg-black text-white flex flex-col p-[1.5vw] gap-[1.5vh]" data-testid="now-racing-display" data-mode={mode}>
      <header className="flex items-baseline justify-between">
        <h1 className="text-[5vh] font-black tracking-wide">
          {mode === "flash" ? "RESULTS" : mode === "between-rounds" ? "ROUND COMPLETE" : "NOW RACING"}
        </h1>
        <div className="text-[4vh] font-bold text-zinc-300" data-testid="display-title">
          {tilesHeat ? heatTitle(tilesHeat) : ""}
        </div>
      </header>

      <section className="flex-1 min-h-0">
        {mode === "waiting" && (
          <div className="h-full flex items-center justify-center text-[6vh] font-bold text-zinc-500">
            {current === undefined ? "Connecting…" : "Racing will start soon"}
          </div>
        )}
        {(mode === "racing" || mode === "flash") && tilesHeat && (
          <LaneTiles heat={tilesHeat} usableLanes={usableLanes} photos={photos} />
        )}
        {mode === "between-rounds" && current && <BetweenRounds heat={current} />}
      </section>

      <footer className="grid grid-cols-2 gap-[1.5vw] h-[20vh]">
        <HeatStrip label="Last heat" heat={last} show="places" emptyText="No results yet" testId="last-heat" />
        <HeatStrip label="On deck" heat={onDeck} show="lanes" emptyText={hasNext === false ? "End of round" : "—"} testId="on-deck" />
      </footer>
    </main>
  );
}
