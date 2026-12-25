import { fetchPinewoodAPI } from "@/lib/api/api";

/** How often a screen asks whether anything changed. A change shows within 5 seconds (#89). */
export const POLL_MS = 3000;
/** Reload this often anyway, for changes made outside the API (scripts, the database). */
export const FORCE_MS = 60_000;

export async function fetchDataVersion(): Promise<string | undefined> {
  const res = await fetchPinewoodAPI("/api/data-version");
  if (!res.ok) return undefined;
  return (await res.json())?.version;
}

interface Options {
  fetchVersion?: () => Promise<string | undefined>;
  isHidden?: () => boolean;
}

/**
 * One poller shared by every table on the screen. Listeners are called when the
 * data version changes. It stops when the last one leaves, and asks nothing
 * while the tab is hidden.
 */
export function createRefreshSignal({
  fetchVersion = fetchDataVersion,
  isHidden = () => typeof document !== "undefined" && document.hidden,
}: Options = {}) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Each start gets a number, so a stopped run can't schedule another poll.
  let run = 0;
  let seen: string | undefined;
  let signalledAt = 0;

  async function poll(mine: number) {
    if (!isHidden()) {
      // A failed check is retried on the next tick.
      const version = await fetchVersion().catch(() => undefined);
      if (mine !== run) return;
      if (version !== undefined) {
        const due = version !== seen || Date.now() - signalledAt >= FORCE_MS;
        // The first answer only records where we are: the tables just loaded.
        const first = seen === undefined;
        seen = version;
        if (first) signalledAt = Date.now();
        else if (due) {
          signalledAt = Date.now();
          listeners.forEach((listener) => listener());
        }
      }
    }
    timer = setTimeout(() => poll(mine), POLL_MS);
  }

  return function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    if (listeners.size === 1) void poll(++run);
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      run++;
      clearTimeout(timer);
      seen = undefined;
    };
  };
}

export const subscribeToDataChanges = createRefreshSignal();
