"use client";
import { useEffect, useState } from "react";
import { fetchCarById, getCarImage } from "@/lib/api/cars";

// The display asks for each car's photo link once and keeps it for as long as
// the page is open (#90), so the browser loads each photo only once.
const photoCache = new Map<number, Promise<string>>();

function loadPhoto(carId: number): Promise<string> {
  let photo = photoCache.get(carId);
  if (!photo) {
    photo = fetchCarById(String(carId))
      .then((car) => getCarImage(car?.photoUrl ?? undefined))
      .catch(() => "");
    photoCache.set(carId, photo);
  }
  return photo;
}

/** Photo URLs by car ID for the given cars; a car with no photo maps to "". */
export function useCarPhotos(carIds: number[]): Map<number, string> {
  const [photos, setPhotos] = useState<Map<number, string>>(new Map());
  const key = [...new Set(carIds)].sort((a, b) => a - b).join(",");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const ids = key.split(",").map(Number);
    Promise.all(ids.map(async (id) => [id, await loadPhoto(id)] as const)).then((pairs) => {
      if (cancelled) return;
      setPhotos((prev) => {
        const next = new Map(prev);
        for (const [id, url] of pairs) next.set(id, url);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return photos;
}
