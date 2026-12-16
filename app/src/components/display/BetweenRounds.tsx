"use client";
import React, { useEffect, useMemo, useState } from "react";
import { Car, fetchCarsByRacerType, getCarImage } from "@/lib/api/cars";
import { RacerType } from "@/lib/api/racers";
import { fetchResultsByRacerType, RaceResult, RaceType, RACE_TYPE_LABELS } from "@/lib/api/races";
import { betweenRoundsSlide, DisplayHeat, ordinal, shortName, standingsRows } from "@/lib/display/nowRacing";
import { logger } from "@/lib/utils/log";

/** How long each standings or photo slide stays up between rounds. */
export const SLIDE_MS = 8000;

interface BetweenRoundsProps {
  // The round's last heat, already scored.
  heat: DisplayHeat;
}

/**
 * Shown when the round has no heats left (#90): the division's provisional
 * standings for the round, rotating with a slideshow of its car photos.
 */
export default function BetweenRounds({ heat }: BetweenRoundsProps) {
  const [results, setResults] = useState<RaceResult[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [slide, setSlide] = useState(0);
  const { raceType, racerType } = heat;

  useEffect(() => {
    let cancelled = false;
    fetchResultsByRacerType(raceType as RaceType, racerType as RacerType)
      .then((r) => { if (!cancelled) setResults(r); })
      .catch((err) => logger.debug("display", "Could not load standings", err));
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
    () => new Map(cars.map((c) => [Number(c.id), { name: c.name, racerName: c.racer?.name ?? "" }])),
    [cars],
  );
  const rows = useMemo(() => standingsRows(results, carInfo), [results, carInfo]);
  const withPhotos = useMemo(() => cars.filter((c) => getCarImage(c.image)), [cars]);

  const division = racerType ? racerType[0].toUpperCase() + racerType.slice(1) : "";
  const stage = RACE_TYPE_LABELS[raceType as RaceType] ?? "";
  const show = betweenRoundsSlide(slide, withPhotos.length);

  if (show === "standings") {
    return (
      <div className="h-full flex flex-col items-center" data-testid="standings-slide">
        <h2 className="text-[5vh] font-black">Provisional standings</h2>
        <div className="text-[3vh] text-zinc-400 mb-[2vh]">{division} {stage}</div>
        <ol className="w-[70vw] text-[3.4vh] leading-snug">
          {rows.map((r) => (
            <li key={r.carId} className="grid grid-cols-[8vw_10vw_1fr_1fr] gap-[1vw] border-b border-zinc-800 py-[0.5vh]">
              <span className="font-black text-yellow-300">{ordinal(r.place)}</span>
              <span className="font-bold">#{r.carId}</span>
              <span className="truncate">{r.carName}</span>
              <span className="truncate text-zinc-300">{r.racerName}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const car = withPhotos[show];
  return (
    <div className="h-full flex flex-col items-center justify-center" data-testid="photo-slide">
      {/* Car photos are base64 data URIs, which next/image can't optimise. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={getCarImage(car.image)} alt={car.name} className="max-h-[70%] max-w-[80vw] object-contain rounded-[1vw]" />
      <div className="mt-[2vh] text-[6vh] font-black">#{car.id} {car.name}</div>
      <div className="text-[4vh] text-zinc-300">{shortName(car.racer?.name)}</div>
    </div>
  );
}
