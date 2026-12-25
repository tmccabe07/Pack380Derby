"use client";
import { useEffect, useState } from "react";
import { getCompetitionConfig } from "@/lib/api/competition";
import { Den } from "@/lib/utils/dens";

/**
 * The configured dens. Empty while loading, when none are set up, or if they
 * can't be read; the den is then typed, and the server still checks it.
 */
export function useDens(): Den[] {
  const [dens, setDens] = useState<Den[]>([]);
  useEffect(() => {
    let ignore = false;
    getCompetitionConfig()
      .then((config) => {
        if (!ignore) setDens(config.dens ?? []);
      })
      .catch(() => undefined);
    return () => { ignore = true; };
  }, []);
  return dens;
}
