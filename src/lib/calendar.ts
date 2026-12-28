import { absoluteUrl } from "@/config/site-url";
import { LOCATION_NOT_ANNOUNCED } from "@/lib/display";
import { safeExternalUrl } from "@/lib/event-detail";
import { isCurrent } from "@/lib/opportunities";
import { addDays, dateKey, zonedParts } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// "Add to calendar": a prefilled Google Calendar link and an .ics file (Apple
// Calendar, Outlook and others), both built from the same entry so they always agree.
//
// Only what the listing states goes in. A dated event without an announced time is an
// all-day entry. An ongoing role has no date of its own, so there's no entry until
// the student picks the day they plan to go; that becomes an all-day entry with the
// role's schedule in the notes.

/** Wall-clock times are in the listing's own time zone, always this one today (checked by a test). */
export const CALENDAR_TIME_ZONE = "America/New_York";

export interface CalendarEntry {
  uid: string;
  title: string;
  /** All day: "20270320", with `end` the day after the last day. Timed: "20270109T090000", Eastern Time. */
  allDay: boolean;
  start: string;
  /** Null when the organizer gives a start time but no end. */
  end: string | null;
  location: string;
  description: string;
}

const compactDay = (key: string) => key.replaceAll("-", "");

function localStamp(iso: string): string {
  const p = zonedParts(new Date(iso), CALENDAR_TIME_ZONE);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${p.year}${two(p.month)}${two(p.day)}T${two(p.hour)}${two(p.minute)}${two(p.second)}`;
}

/** Whether to offer the button: not for cancelled listings or events that are over. */
export function canAddToCalendar(o: Opportunity, now: Date): boolean {
  return !o.isCancelled && (o.kind === "ongoing" || isCurrent(o, now));
}

function locationLine(o: Opportunity): string {
  if (o.locationPrecision === "undisclosed") return `${LOCATION_NOT_ANNOUNCED} (${o.city})`;
  const place = o.address ?? o.city;
  return o.venueName && o.venueName !== place ? `${o.venueName}, ${place}` : place;
}

function descriptionText(o: Opportunity): string {
  const signup = safeExternalUrl(o.signup.url);
  return [
    signup ? `Sign up: ${signup}` : `Organizer's page: ${o.sourceUrl}`,
    "Adding this to your calendar doesn't sign you up.",
    o.kind === "ongoing"
      ? `Schedule: ${o.schedule}. You picked this day, so confirm your shift and its time with the organizer.`
      : o.timeConfirmed
        ? null
        : "The time hasn't been announced yet. Check with the organizer.",
    o.locationPrecision === "undisclosed" && o.locationNote ? `Location: ${o.locationNote}` : null,
    `Hosted by ${o.organizer}`,
    `Details: ${absoluteUrl(`/events/${encodeURIComponent(o.id)}`)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The calendar entry, or null for an ongoing role until a day ("YYYY-MM-DD") is picked. */
export function calendarEntry(o: Opportunity, day: string | null = null): CalendarEntry | null {
  const shared = { title: o.title, location: locationLine(o), description: descriptionText(o) };
  if (o.kind === "ongoing") {
    if (!day) return null;
    return { ...shared, uid: `${o.id}-${day}@volunlocate`, allDay: true, start: compactDay(day), end: compactDay(addDays(day, 1)) };
  }
  const uid = `${o.id}@volunlocate`;
  if (!o.timeConfirmed) {
    const first = dateKey(new Date(o.startsAt), CALENDAR_TIME_ZONE);
    const last = o.endsAt ? dateKey(new Date(o.endsAt), CALENDAR_TIME_ZONE) : first;
    return { ...shared, uid, allDay: true, start: compactDay(first), end: compactDay(addDays(last, 1)) };
  }
  return { ...shared, uid, allDay: false, start: localStamp(o.startsAt), end: o.endsAt ? localStamp(o.endsAt) : null };
}

/** Opens Google Calendar's "new event" page (or its app on phones) with everything filled in. */
export function googleCalendarUrl(entry: CalendarEntry): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: entry.title,
    dates: `${entry.start}/${entry.end ?? entry.start}`,
    ctz: CALENDAR_TIME_ZONE,
    location: entry.location,
    details: entry.description,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Where a listing's .ics file is served (src/app/events/[id]/calendar.ics/route.ts). */
export function icsPath(o: Opportunity, day: string | null = null): string {
  return `/events/${encodeURIComponent(o.id)}/calendar.ics${o.kind === "ongoing" && day ? `?day=${day}` : ""}`;
}

// iCalendar text (RFC 5545): backslashes, semicolons, commas and line breaks are escaped.
const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 bytes continue on the next line after a space, never splitting a character. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (bytes + size > 75) {
      out.push(current);
      current = " ";
      bytes = 1;
    }
    current += char;
    bytes += size;
  }
  return [...out, current].join("\r\n");
}

// US Eastern Time since 2007, so apps that don't know the zone's name still get daylight saving right.
const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${CALENDAR_TIME_ZONE}`,
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:-0500",
  "TZOFFSETTO:-0400",
  "TZNAME:EDT",
  "DTSTART:20070311T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:-0400",
  "TZOFFSETTO:-0500",
  "TZNAME:EST",
  "DTSTART:20071104T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

/** The .ics file's contents. `createdAt` is the file's own timestamp, which the format requires. */
export function icsFile(entry: CalendarEntry, createdAt: Date): string {
  const kind = entry.allDay ? ";VALUE=DATE" : `;TZID=${CALENDAR_TIME_ZONE}`;
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//VolunLocate//Add to calendar//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      ...(entry.allDay ? [] : VTIMEZONE),
      "BEGIN:VEVENT",
      `UID:${entry.uid}`,
      `DTSTAMP:${createdAt.toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
      `DTSTART${kind}:${entry.start}`,
      ...(entry.end ? [`DTEND${kind}:${entry.end}`] : []),
      `SUMMARY:${escapeText(entry.title)}`,
      `LOCATION:${escapeText(entry.location)}`,
      `DESCRIPTION:${escapeText(entry.description)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}
