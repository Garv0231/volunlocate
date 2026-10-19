// Data access for listings. The catalog is curated by hand (src/data/catalog.ts);
// a later stage can swap these functions for database queries without changing the UI.

import { CATALOG } from "@/data/catalog";
import type { Opportunity } from "@/lib/types";

export function getEvents(): Opportunity[] {
  return CATALOG;
}

export function getEventById(id: string): Opportunity | null {
  return CATALOG.find((e) => e.id === id) ?? null;
}

export function getAllEventIds(): string[] {
  return CATALOG.map((e) => e.id);
}

export function getEventInfo(id: string): { title: string; summary: string; organizer: string } | null {
  const event = getEventById(id);
  return event ? { title: event.title, summary: event.summary, organizer: event.organizer } : null;
}

/** The most recent verification date across the catalog ("YYYY-MM-DD"), if any. */
export function catalogLastVerified(): string | null {
  const dates = CATALOG.map((e) => e.lastVerifiedAt).filter((d): d is string => d !== null);
  return dates.length ? dates.sort().at(-1)!.slice(0, 10) : null;
}
