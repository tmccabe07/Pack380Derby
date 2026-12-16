"use client";
import { useEffect, useState } from "react";
import { state } from "@/lib/utils/state";

export const LOGGED_IN_CAR_KEY = "logged_in_carId";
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
  const [carId, setCarId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setCarId(state.getItem(LOGGED_IN_CAR_KEY));
    read();
    window.addEventListener(CHANGE_EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(CHANGE_EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  return carId;
}
