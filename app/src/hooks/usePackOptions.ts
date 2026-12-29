"use client";
import { useEffect, useState } from "react";
import { fetchRacers } from "@/lib/api/racers";
import { packOptions } from "@/lib/utils/packs";

/** The packs entered so far, for suggestions and the results filter. */
export function usePackOptions(): string[] {
  const [packs, setPacks] = useState<string[]>([]);
  useEffect(() => {
    let ignore = false;
    fetchRacers()
      .then((racers) => { if (!ignore) setPacks(packOptions(racers)); })
      // The pack box and filter work without the list.
      .catch(() => undefined);
    return () => { ignore = true; };
  }, []);
  return packs;
}
