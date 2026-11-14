"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { FAVORITES_STORAGE_KEY, parseFavorites, toggleFavorite } from "@/lib/favorites";
import { createLocalStore } from "@/lib/local-store";

// Favorites live in localStorage (no account needed). If storage is blocked or
// full, e.g. in some private windows, they're kept in memory for this tab and
// `kept` turns false so pages can say so (see local-store.ts).
const store = createLocalStore(() => window.localStorage, FAVORITES_STORAGE_KEY, { empty: "[]" });
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Keeps favorites in sync across open tabs.
  const onStorage = (e: StorageEvent) => {
    if (e.key === FAVORITES_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavorites() {
  // null on the server and during hydration, so markup matches.
  const raw = useSyncExternalStore(subscribe, store.read, () => null);
  const ids = useMemo(() => parseFavorites(raw), [raw]);
  const ready = raw !== null;

  const toggle = useCallback((id: string) => {
    store.write(JSON.stringify(toggleFavorite(parseFavorites(store.read()), id)));
    listeners.forEach((listener) => listener());
  }, []);

  const isFavorite = useCallback((id: string) => ids.includes(id), [ids]);

  return {
    ids,
    isFavorite,
    toggle,
    ready,
    /**
     * False when this browser won't keep the list: storage is blocked, or the last
     * save could only be held in memory. Always true before `ready`.
     */
    kept: !ready || (store.persisted && store.canStore()),
  };
}
