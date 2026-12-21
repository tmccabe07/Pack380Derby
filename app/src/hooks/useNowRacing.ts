"use client";
import { useEffect, useState } from "react";
import { fetchCurrentHeat, fetchNextHeat } from "@/lib/api/heats";
import { fetchHeatLanes, fetchRaceLanes } from "@/lib/api/races";
import { DisplayHeat, FLASH_MS, fromCurrentHeat, fromHeatLanes, isScored, latestScoredHeatBefore, sameHeat } from "@/lib/display/nowRacing";
import { logger } from "@/lib/utils/log";

/** How often the display asks the server for the current heat (#90 wants changes within 3 seconds). */
export const POLL_MS = 2000;

export interface NowRacingState {
  // undefined until the first answer from the server.
  current: DisplayHeat | null | undefined;
  // The most recent heat with all its places, for the "Last heat" strip.
  last: DisplayHeat | null;
  // A heat that was just saved, shown with its places for a few seconds.
  flash: DisplayHeat | null;
  // The next heat to race in the same round and division.
  onDeck: DisplayHeat | null;
  // Whether the round has a heat left after the current one; undefined while unknown.
  hasNext: boolean | undefined;
}

async function loadHeat(raceId: number, heatId: number): Promise<DisplayHeat | null> {
  return fromHeatLanes(await fetchHeatLanes(raceId, heatId));
}

/**
 * Follows the server's current-heat pointer (#88) for the projector display.
 *
 * "Save and next heat" moves the pointer as soon as a heat is saved, so when
 * the pointer moves the display reloads the heat it was showing: if that heat
 * now has its places, it becomes the "last heat" and flashes on the big tiles
 * before the new heat shows. When the page opens partway through a race (or
 * after a refresh) it fills the "Last heat" strip from the latest scored heat
 * before the current one in the same race.
 */
export function useNowRacing(pollMs = POLL_MS): NowRacingState {
  const [state, setState] = useState<NowRacingState>({
    current: undefined,
    last: null,
    flash: null,
    onDeck: null,
    hasNext: undefined,
  });
  useEffect(() => {
    let cancelled = false;
    let busy = false;
    // What this polling run has seen. Kept per run, not in refs: React starts
    // effects twice in development, and a cancelled first run must not leave
    // behind "already loaded" markers for results it never showed.
    const previous = { current: null as DisplayHeat | null };
    const onDeckKey = { current: null as string | null };
    const lastHeat = { current: null as DisplayHeat | null };
    // The current heat we looked up an earlier scored heat for, so the race's heats load once, not every poll.
    const lookedUpLastFor = { current: null as string | null };

    async function poll() {
      if (busy) return;
      busy = true;
      try {
        const server = await fetchCurrentHeat();
        const current = server ? fromCurrentHeat(server) : null;
        const before = previous.current;
        const changes: Partial<NowRacingState> = { current };

        // The pointer moved: if the heat we were showing is now scored, show its places.
        if (before && !sameHeat(before, current)) {
          const finished = await loadHeat(before.raceId, before.heatId).catch(() => null);
          if (finished && isScored(finished)) {
            changes.last = finished;
            changes.flash = finished;
          }
        }
        // The current heat itself was saved without the pointer moving (the
        // round's last heat, or plain Save Heat): flash it once, when it
        // first shows as scored.
        if (isScored(current)) {
          changes.last = current;
          if (sameHeat(before, current) && !isScored(before)) changes.flash = current;
        }

        // Nothing in the strip yet (the page just opened): use the race's
        // latest scored heat before this one.
        const currentKey = current ? `${current.raceId}:${current.heatId}` : null;
        if (!changes.last && !lastHeat.current && current && lookedUpLastFor.current !== currentKey) {
          lookedUpLastFor.current = currentKey;
          const raceLanes = await fetchRaceLanes(current.raceId).catch(() => []);
          const earlier = latestScoredHeatBefore(raceLanes, current.heatId);
          if (earlier) changes.last = earlier;
        }
        if (changes.last) lastHeat.current = changes.last;

        if (current) {
          const next = await fetchNextHeat(current.raceId, current.heatId);
          changes.hasNext = next !== null;
          const key = next ? `${next.raceId}:${next.heatId}` : null;
          // Lanes for "On deck" only need loading when the next heat changes.
          if (key !== onDeckKey.current) {
            changes.onDeck = next ? await loadHeat(next.raceId, next.heatId) : null;
            onDeckKey.current = key;
          }
        } else {
          changes.hasNext = undefined;
          changes.onDeck = null;
          onDeckKey.current = null;
        }

        previous.current = current;
        if (!cancelled) setState((s) => ({ ...s, ...changes }));
      } catch (err) {
        // Keep showing what we have; the next poll tries again.
        logger.debug("display", "Could not refresh the current heat", err);
      } finally {
        busy = false;
      }
    }

    poll();
    const timer = setInterval(poll, pollMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pollMs]);

  // End the flash after a few seconds.
  useEffect(() => {
    if (!state.flash) return;
    const timer = setTimeout(() => setState((s) => ({ ...s, flash: null })), FLASH_MS);
    return () => clearTimeout(timer);
  }, [state.flash]);

  return state;
}
