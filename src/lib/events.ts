// Data access for listings. The catalog is curated by hand (src/data/catalog.ts);
// the automatic checker's confirmations (src/data/source-status.json) are applied
// on top. A later stage can swap these functions for database queries without
// changing the UI.

import { site } from "@/config/site";
import { CATALOG as CURATED } from "@/data/catalog";
import sourceStatus from "@/data/source-status.json";
import { checkedDate } from "@/lib/availability";
import { type SourceStatusFile, withSourceStatus } from "@/lib/source-status";
import { dateKey } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

const STATUS = sourceStatus as SourceStatusFile;
const CATALOG: Opportunity[] = CURATED.map((o) => withSourceStatus(o, STATUS.listings[o.id]));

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

/** The most recent verification date across the catalog ("YYYY-MM-DD" in Eastern Time), if any. */
export function catalogLastVerified(): string | null {
  const times = CATALOG.flatMap((e) => (e.lastVerifiedAt ? [checkedDate(e.lastVerifiedAt).getTime()] : []));
  return times.length ? dateKey(new Date(Math.max(...times)), site.timeZone) : null;
}
