"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { FAVORITES_STORAGE_KEY, parseFavorites, toggleFavorite } from "@/lib/favorites";

// Favorites live in localStorage (no account needed). If storage is blocked,
// e.g. in some private windows, they fall back to memory for the session.
const listeners = new Set<() => void>();
let memoryValue: string | null = null;

function read(): string {
  if (memoryValue !== null) return memoryValue;
  try {
    return window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function write(value: string) {
  try {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, value);
    memoryValue = null;
  } catch {
    memoryValue = value;
  }
  listeners.forEach((listener) => listener());
}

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
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const ids = useMemo(() => parseFavorites(raw), [raw]);

  const toggle = useCallback((id: string) => {
    write(JSON.stringify(toggleFavorite(parseFavorites(read()), id)));
  }, []);

  const isFavorite = useCallback((id: string) => ids.includes(id), [ids]);

  return { ids, isFavorite, toggle, ready: raw !== null };
}
