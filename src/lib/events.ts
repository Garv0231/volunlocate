// Data access for events. Milestone 1 serves sample data only; a later
// milestone replaces these functions with database queries.

import { site } from "@/config/site";
import { buildSampleEvents, SAMPLE_EVENT_IDS, sampleEventInfo } from "@/data/sample-events";
import { dateKey } from "@/lib/time";
import type { VolunteerEvent } from "@/lib/types";

let cache: { key: string; events: VolunteerEvent[] } | null = null;

export function getEvents(now: Date): VolunteerEvent[] {
  const key = dateKey(now, site.timeZone);
  if (cache?.key !== key) cache = { key, events: buildSampleEvents(key) };
  return cache.events;
}

export function getEventById(id: string, now: Date): VolunteerEvent | null {
  return getEvents(now).find((e) => e.id === id) ?? null;
}

export function getAllEventIds(): string[] {
  return SAMPLE_EVENT_IDS;
}

export function getEventInfo(id: string): { title: string; summary: string } | null {
  return sampleEventInfo(id);
}
