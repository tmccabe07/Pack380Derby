"use client";
import React, { useEffect, useMemo, useState } from "react";
import { Car, fetchCarsByRacerType, getCarImage } from "@/lib/api/cars";
import { RacerType } from "@/lib/api/racers";
import { fetchResultsByRacerType, RaceResult, RaceType, RACE_TYPE_LABELS } from "@/lib/api/races";
import { divisionLabel } from "@/lib/utils/race-labels";
import { betweenRoundsSlide, DisplayHeat, InfoSlide, ordinal, racerLine, standingsRows } from "@/lib/display/nowRacing";
import { fetchTeamStandings, TeamStandings } from "@/lib/api/results";
import TeamStandingsSlide from "./TeamStandingsSlide";
import { isPublishableStage } from "@/lib/api/publication";
import { logger } from "@/lib/utils/log";
import { useEntrySettings } from "@/hooks/useEntrySettings";

/** How long each standings or photo slide stays up between rounds. */
export const SLIDE_MS = 8000;

interface BetweenRoundsProps {
  // The round's last heat, already scored.
  heat: DisplayHeat;
}

/**
 * Shown when the round has no heats left (#90): the division's provisional
 * standings for the round and the cub den and rank standings (#108), rotating
 * with a slideshow of its car photos.
 */
export default function BetweenRounds({ heat }: BetweenRoundsProps) {
  const [results, setResults] = useState<RaceResult[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [slide, setSlide] = useState(0);
  const [teams, setTeams] = useState<TeamStandings | null>(null);
  const { raceType, racerType } = heat;
  const { multiPack } = useEntrySettings();

  // Standings are reloaded on every slide, so publishing a round shows its
  // standings within one slide (#97).
  useEffect(() => {
    let cancelled = false;
    fetchResultsByRacerType(raceType as RaceType, racerType as RacerType)
      .then((r) => { if (!cancelled) setResults(r); })
      .catch((err) => logger.debug("display", "Could not load standings", err));
    return () => { cancelled = true; };
  }, [raceType, racerType, slide]);

  // Reloaded on every slide too, so publishing a round updates them.
  useEffect(() => {
    let cancelled = false;
    fetchTeamStandings()
      .then((t) => { if (!cancelled) setTeams(t); })
      .catch((err) => logger.debug("display", "Could not load den standings", err));
    return () => { cancelled = true; };
  }, [slide]);

  useEffect(() => {
    let cancelled = false;
    fetchCarsByRacerType(racerType as RacerType)
      .then((c) => { if (!cancelled) setCars(c); })
      .catch((err) => logger.debug("display", "Could not load cars", err));
    return () => { cancelled = true; };
  }, [raceType, racerType]);

  useEffect(() => {
    const timer = setInterval(() => setSlide((s) => s + 1), SLIDE_MS);
    return () => clearInterval(timer);
  }, []);

  const carInfo = useMemo(
    () => new Map(cars.map((c) => [Number(c.id), { carNumber: c.carNumber, name: c.name, racerName: c.racer?.name ?? "" }])),
    [cars],
  );
  const rows = useMemo(() => standingsRows(results, carInfo), [results, carInfo]);
  const withPhotos = useMemo(() => cars.filter((c) => c.photoUrl), [cars]);

  const division = divisionLabel(racerType);
  const stage = RACE_TYPE_LABELS[raceType as RaceType] ?? "";
  // The server returns no totals for a semifinal or final that isn't published,
  // so the projector never shows standings before the announcer reveals them.
  const standingsHidden = rows.length === 0 && isPublishableStage(raceType as RaceType);
  const info: InfoSlide[] = [];
  // No rows while no car has run all its heats (#89).
  if (rows.length) info.push("standings");
  else if (!withPhotos.length) info.push("waiting");
  if (teams?.dens?.length) info.push("dens");
  if (teams?.ranks?.length) info.push("ranks");
  const show = betweenRoundsSlide(slide, withPhotos.length, info);

  if (show === "waiting") {
    return (
      <div className="h-full flex items-center justify-center text-[6vh] font-bold text-zinc-400" data-testid="results-pending">
        {division} {stage} results coming soon
      </div>
    );
  }

  if (teams && (show === "dens" || show === "ranks")) {
    return <TeamStandingsSlide teams={teams} kind={show} />;
  }

  if (show === "standings") {
    return (
      <div className="h-full flex flex-col items-center" data-testid="standings-slide">
        <h2 className="text-[5vh] font-black">Provisional standings</h2>
        <div className="text-[3vh] text-zinc-400 mb-[2vh]">{division} {stage}</div>
        <ol className="w-[70vw] text-[3.4vh] leading-snug">
          {rows.map((r) => (
            <li key={r.carId} className="grid grid-cols-[8vw_10vw_1fr_1fr] gap-[1vw] border-b border-zinc-800 py-[0.5vh]">
              <span className="font-black text-yellow-300">{ordinal(r.place)}</span>
              <span className="font-bold">#{r.carNumber}</span>
              <span className="truncate">{r.carName}</span>
              <span className="truncate text-zinc-300">{r.racerName}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const car = withPhotos[Number(show)];
  const caption = standingsHidden ? <div className="mt-[1vh] text-[3vh] text-zinc-400" data-testid="results-pending">{division} {stage} results coming soon</div> : null;
  return (
    <div className="h-full flex flex-col items-center justify-center" data-testid="photo-slide">
      {/* Car photos are private, so they don't go through next/image. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getCarImage(car.photoUrl ?? undefined)} alt={car.name} className="max-h-[70%] max-w-[80vw] object-contain rounded-[1vw]" />
      <div className="mt-[2vh] text-[6vh] font-black">#{car.carNumber} {car.name}</div>
      <div className="text-[4vh] text-zinc-300">{racerLine(car.racer?.name, multiPack ? car.racer?.pack : null)}</div>
      {caption}
    </div>
  );
}
