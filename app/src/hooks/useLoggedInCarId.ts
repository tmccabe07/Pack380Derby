"use client";
import { useEffect, useMemo, useState } from "react";
import { state } from "@/lib/utils/state";
import type { Racer } from "@/lib/api/racers";

export const LOGGED_IN_CAR_KEY = "logged_in_carId";
export const LOGGED_IN_RACER_KEY = "logged_in_racer";
const CHANGE_EVENT = "logged-in-car-changed";

/** Tell every mounted useLoggedInCarId() that the signed-in racer's car changed. */
export function notifyLoggedInCarChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Whether a row's car is the signed-in racer's own car. */
export function isLoggedInCar(carId: number | string | null | undefined, loggedInCarId: string | null): boolean {
  return !!loggedInCarId && carId !== null && carId !== undefined && String(carId) === String(loggedInCarId);
}

/**
 * The signed-in racer's car ID, kept current when they switch racers without a
 * reload (#92). Each racer has one car (decision 0017).
 */
export function useLoggedInCarId(): string | null {
  return useStoredSelection(LOGGED_IN_CAR_KEY);
}

/**
 * The signed-in racer, kept current the same way. Null when nobody is picked.
 */
export function useLoggedInRacer(): Racer | null {
  const stored = useStoredSelection(LOGGED_IN_RACER_KEY);
  return useMemo(() => {
    if (!stored) return null;
    try {
      return JSON.parse(stored) as Racer;
    } catch {
      return null;
    }
  }, [stored]);
}

function useStoredSelection(key: string): string | null {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setValue(state.getItem(key));
    read();
    window.addEventListener(CHANGE_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(CHANGE_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, [key]);
  return value;
}
