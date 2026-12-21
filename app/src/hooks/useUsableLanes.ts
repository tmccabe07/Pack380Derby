"use client";
import { useEffect, useState } from "react";
import { getCompetitionConfig } from "@/lib/api/competition";
import { logger } from "@/lib/utils/log";

/**
 * The usable lanes from the competition config, used to show a heat's empty
 * lanes (#86). Empty until loaded; if loading fails it stays empty, and heats
 * show just the lanes that have a car.
 */
export function useUsableLanes(): number[] {
  const [usableLanes, setUsableLanes] = useState<number[]>([]);
  useEffect(() => {
    let cancelled = false;
    getCompetitionConfig()
      .then((config) => {
        if (!cancelled) setUsableLanes(config.usableLanes ?? []);
      })
      .catch((error: unknown) => logger.debug("heats", "Could not load usable lanes", error));
    return () => {
      cancelled = true;
    };
  }, []);
  return usableLanes;
}
