"use client";
import { useEffect, useState } from "react";
import { subscribeToDataChanges } from "@/lib/refresh/dataVersion";

/**
 * A number that goes up when the server's data changes (#89). Add it to a
 * loading effect's dependencies to reload, keeping what's on screen meanwhile.
 */
export function useRefreshKey(): number {
  const [key, setKey] = useState(0);
  useEffect(() => subscribeToDataChanges(() => setKey((k) => k + 1)), []);
  return key;
}
