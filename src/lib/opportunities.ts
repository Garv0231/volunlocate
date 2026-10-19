import type { DatedOpportunity, OngoingOpportunity, Opportunity } from "@/lib/types";

/** Ongoing listings not re-verified within this many days are treated as stale. */
export const REVERIFY_AFTER_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a dated event is over. Without an end time, that's its start time. */
export function eventEnd(event: DatedOpportunity): Date {
  return new Date(event.endsAt ?? event.startsAt);
}

export function isStale(opportunity: OngoingOpportunity, now: Date): boolean {
  if (opportunity.lastVerifiedAt === null) return false;
  return now.getTime() - new Date(opportunity.lastVerifiedAt).getTime() > REVERIFY_AFTER_DAYS * DAY_MS;
}

/** Whether a listing should still be shown: dated events until they end, ongoing ones until stale. */
export function isCurrent(opportunity: Opportunity, now: Date): boolean {
  return opportunity.kind === "event" ? eventEnd(opportunity) > now : !isStale(opportunity, now);
}

/** Dated events first, soonest first; then ongoing roles. Returns 0 for ties. */
export function compareByDate(a: Opportunity, b: Opportunity): number {
  if (a.kind !== b.kind) return a.kind === "event" ? -1 : 1;
  return a.kind === "event" && b.kind === "event" ? a.startsAt.localeCompare(b.startsAt) : 0;
}
