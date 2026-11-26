import { HOUR_LIMITS, type EntryInput } from "@/lib/hours";
import { dateKey } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// The "Log hours" shortcut: from a saved opportunity or its page, open the hour
// tracker with the organization, activity and date filled in. Everything stays in
// the browser: the link carries only the listing's ID, and the hours themselves are
// always typed by the volunteer, never guessed.

/** The hour tracker, opened to log hours for one listing. */
export function logHoursHref(id: string): string {
  return `/hours?log=${encodeURIComponent(id)}`;
}

/** Whether hours can be logged for a listing yet: ongoing roles always, events once they've started. */
export function canLogHours(o: Opportunity, now: Date): boolean {
  return o.kind === "ongoing" || Date.parse(o.startsAt) <= now.getTime();
}

/**
 * What the new-entry form starts with. The date is the event's own day (in its time
 * zone) once it has started, otherwise today; hours and notes are left for the
 * volunteer to fill in.
 */
export function hoursPrefill(o: Opportunity, now: Date, today: string): Pick<EntryInput, "organization" | "activity" | "date"> {
  const date = o.kind === "event" && Date.parse(o.startsAt) <= now.getTime() ? dateKey(new Date(o.startsAt), o.timeZone) : today;
  return {
    organization: o.organizer.slice(0, HOUR_LIMITS.organization),
    activity: o.title.slice(0, HOUR_LIMITS.activity),
    date: date > today ? today : date,
  };
}
