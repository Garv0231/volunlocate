"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { createHourStore } from "@/lib/hour-storage";
import { type HourLog, HOURS_STORAGE_KEY, parseStoredLog, serializeLog } from "@/lib/hours";

// The hour log lives in localStorage under one key, like favorites. If storage is
// blocked or full, changes are kept in memory for this tab and the page warns
// that they'll be lost (see src/lib/hour-storage.ts).
const store = createHourStore(() => window.localStorage);
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Keeps the log in sync across open tabs.
  const onStorage = (e: StorageEvent) => {
    if (e.key === HOURS_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export type UpdateResult = { ok: true; persisted: boolean } | { ok: false; error: string };

export function useHourLog() {
  // null on the server and during hydration, so markup matches.
  const raw = useSyncExternalStore(subscribe, store.read, () => null);
  const parsed = useMemo(() => parseStoredLog(raw), [raw]);

  /**
   * Applies a change to the latest stored log (not a possibly stale render), so a
   * change made in another tab isn't lost. `change` may throw to refuse the update.
   */
  const update = useCallback((change: (log: HourLog) => HourLog): UpdateResult => {
    let next: HourLog;
    try {
      next = change(parseStoredLog(store.read()).log);
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
    const persisted = store.write(serializeLog(next));
    listeners.forEach((listener) => listener());
    return { ok: true, persisted };
  }, []);

  return {
    log: parsed.log,
    problem: parsed.problem,
    skipped: parsed.skipped,
    ready: raw !== null,
    /** The stored text as read, so data that can't be read can still be downloaded. */
    raw,
    /**
     * False when this browser won't keep the log: storage is blocked, or the last
     * save could only be held in memory (storage full). Always true before `ready`.
     */
    persisted: raw === null || (store.persisted && store.canStore()),
    update,
  };
}
