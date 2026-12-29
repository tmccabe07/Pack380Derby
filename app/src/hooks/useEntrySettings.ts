"use client";
import { useEffect, useState } from "react";
import { getCompetitionConfig } from "@/lib/api/competition";
import { Den } from "@/lib/utils/dens";

export interface EntrySettings {
  /** The configured dens. With none set up, the den is typed. */
  dens: Den[];
  /** Cubs need a pack instead of a den (#103). */
  multiPack: boolean;
}

/**
 * The settings that decide what a racer form asks for. Defaults to a single
 * pack with no den list while loading or if they can't be read; the server
 * still checks what is saved.
 */
export function useEntrySettings(): EntrySettings {
  const [settings, setSettings] = useState<EntrySettings>({ dens: [], multiPack: false });
  useEffect(() => {
    let ignore = false;
    getCompetitionConfig()
      .then((config) => {
        if (!ignore) setSettings({ dens: config.dens ?? [], multiPack: config.multiPack ?? false });
      })
      .catch(() => undefined);
    return () => { ignore = true; };
  }, []);
  return settings;
}
