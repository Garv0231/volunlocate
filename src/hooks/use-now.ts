"use client";

import { useSyncExternalStore } from "react";

// The current time, available only in the browser. Pages are prerendered at
// build time, so anything date-dependent renders after hydration instead of
// baking the build date into the HTML.
let now: Date | null = null;

function subscribe(onChange: () => void) {
  const timer = setInterval(() => {
    now = new Date();
    onChange();
  }, 60_000);
  return () => clearInterval(timer);
}

function getSnapshot(): Date {
  now ??= new Date();
  return now;
}

export function useNow(): Date | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
