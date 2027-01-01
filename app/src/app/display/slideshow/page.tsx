"use client";

import { useEffect, useState } from "react";
import { useEntrySettings } from "@/hooks/useEntrySettings";
import { Car, fetchCarsForAllDivisions, getCarImage } from "@/lib/api/cars";
import { racerLine } from "@/lib/display/nowRacing";
import { logger } from "@/lib/utils/log";

const SLIDE_MS = 6000;
// New check-ins join the slideshow without anyone reloading the page.
const RELOAD_MS = 60000;

/**
 * Projector slideshow of every car with a photo (#111), for before racing and
 * breaks. No sidebar or navigation, like the Now racing display.
 */
export default function SlideshowPage() {
  const [cars, setCars] = useState<Car[]>();
  const [slide, setSlide] = useState(0);
  const { multiPack } = useEntrySettings();

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchCarsForAllDivisions()
        .then((all) => { if (!cancelled) setCars(all.filter((c) => c.photoUrl)); })
        .catch((err) => logger.debug("display", "Could not load cars", err));
    load();
    const reload = setInterval(load, RELOAD_MS);
    const advance = setInterval(() => setSlide((s) => s + 1), SLIDE_MS);
    return () => {
      cancelled = true;
      clearInterval(reload);
      clearInterval(advance);
    };
  }, []);

  const car = cars?.length ? cars[slide % cars.length] : undefined;

  return (
    <main className="h-screen w-screen overflow-hidden bg-black text-white flex flex-col items-center justify-center p-[1.5vw]" data-testid="slideshow">
      {car ? (
        <>
          {/* Car photos are private, so they don't go through next/image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={getCarImage(car.photoUrl ?? undefined)} alt={car.name} className="h-[75vh] max-w-[95vw] object-contain rounded-[1vw]" />
          <div className="mt-[2vh] text-[7vh] font-black">#{car.carNumber} {car.name}</div>
          <div className="text-[4.5vh] text-zinc-300">{racerLine(car.racer?.name, multiPack ? car.racer?.pack : null)}</div>
        </>
      ) : (
        <div className="text-[6vh] font-bold text-zinc-500">{cars ? "No car photos yet" : "Connecting…"}</div>
      )}
    </main>
  );
}
