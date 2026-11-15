import { readAges } from "@/lib/discovery/ages";
import { parseDateLine, WEEKDAY_RE, MONTH_RE, zonedDay, zonedRange } from "@/lib/discovery/dates";
import { blankCandidate } from "@/lib/discovery/extract/shared";
import { stripTags, withoutQuery } from "@/lib/discovery/html";
import type { Candidate, Extraction } from "@/lib/discovery/types";
import { htmlToLines } from "@/lib/source-check/text";
import { dateKey, zonedParts } from "@/lib/time";

// An event's own page on a site using Modern Events Calendar (Chattahoochee Nature
// Center). The listing pages only reach about two weeks ahead, but the event page
// states every date in a line such as
//   "Saturday, November 14, December 12, and February 20 | 8:30AM-12PM"
// Each such line is read strictly (every date must fall on the named weekday) and
// produces one candidate per date. The page's "Add to Google Calendar" link carries
// the next occurrence's exact time, which is used to cross-check the line.

const LOOKS_LIKE_DATES = new RegExp(`^(?:${WEEKDAY_RE})s?\\b.*\\b(?:${MONTH_RE})\\b.*\\d`, "i");

/** The HTML from the element carrying class `startClass` up to the first of `endMarkers`. */
function section(html: string, startClass: string, endMarkers: string[]): string | null {
  // The element itself, not a mention of the class in the page's stylesheet.
  const start = html.search(new RegExp(`<[a-z0-9]+\\b[^>]*class=["'][^"']*\\b${startClass}\\b`, "i"));
  if (start < 0) return null;
  const ends = endMarkers.map((m) => html.indexOf(m, start + startClass.length)).filter((i) => i > start);
  return html.slice(start, ends.length ? Math.min(...ends) : start + 30_000);
}

export function extractMecEventPage(html: string, pageUrl: string, sourceId: string, timeZone: string, now: Date): Extraction {
  const body = section(html, "mec-single-event-description", ["mec-event-export-module", "mec-event-social", "mec-events-meta-group"]);
  const title = stripTags(/<h1\b[^>]*class=["'][^"']*mec-single-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "");
  if (!body || !title) {
    return { candidates: [], next: [], recognized: false, reason: "the event page no longer has the expected title and description blocks" };
  }
  const lines = htmlToLines(body);
  const text = lines.join("\n");
  const ages = readAges(text);
  const base = withoutQuery(pageUrl);

  const address = stripTags(/class=["'][^"']*mec-address[^"']*["'][^>]*>([\s\S]*?)<\/(?:span|dd|div|address)>/i.exec(html)?.[1] ?? "") || null;
  const venueBlock = section(html, "mec-single-event-location", ["mec-single-event-organizer", "mec-single-event-category", "mec-events-meta-group-tags"]);
  const venue = venueBlock ? (stripTags(/class=["'][^"']*\bauthor\b[^"']*["'][^>]*>([\s\S]*?)<\//i.exec(venueBlock)?.[1] ?? "") || null) : null;

  // The next occurrence's exact start and end, from the page's own calendar link.
  const linked = /[?&]dates=(\d{8}T\d{6}Z)(?:\/|%2F)(\d{8}T\d{6}Z)/i.exec(html);
  const fromStamp = (s: string) => new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`);
  const linkedStart = linked ? fromStamp(linked[1]) : null;
  const clock = (d: Date) => {
    const p = zonedParts(d, timeZone);
    return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  };

  const candidates: Candidate[] = [];
  const unread: string[] = [];
  const today = dateKey(now, timeZone);
  for (const line of lines) {
    if (!LOOKS_LIKE_DATES.test(line)) continue;
    const parsed = parseDateLine(line, now, timeZone);
    if (!parsed) {
      unread.push(line);
      continue;
    }
    for (const date of parsed.dates) {
      if (date < today) continue;
      const c = blankCandidate(sourceId, base, title);
      c.key = `${base}#${date}`;
      Object.assign(c, parsed.time ? zonedRange(date, parsed.time, timeZone) : zonedDay(date, timeZone));
      c.timeConfirmed = parsed.time !== null;
      if (linkedStart && parsed.time && dateKey(linkedStart, timeZone) === date && clock(linkedStart) !== parsed.time[0]) {
        c.conflicts.push(`the page says ${parsed.time[0]} but its calendar link says ${clock(linkedStart)} for ${date}`);
        c.timeConfirmed = false;
        Object.assign(c, zonedDay(date, timeZone));
      }
      c.location.name = venue;
      c.location.address = address;
      c.text = text;
      Object.assign(c, { minAge: ages.minAge, guardianRequiredUnder: ages.guardianRequiredUnder, ageEvidence: ages.evidence });
      if (/\bcancel+ed\b/i.test(`${title} ${line}`)) c.cancelled = true;
      // These pages ask volunteers to email; they link no sign-up form.
      c.signupUrl = /<a\b[^>]*class=["'][^"']*mec-booking-button[^"']*["']/i.test(html) ? base : null;
      candidates.push(c);
    }
  }
  if (candidates.length === 0 && unread.length > 0) {
    return { candidates, next: [], recognized: false, reason: `the event's date line couldn't be read: "${unread[0].slice(0, 120)}"` };
  }
  // A line that couldn't be read alongside ones that could: the dates we do have are
  // reported, with the unread line as a conflict on each so a person looks.
  for (const c of candidates) for (const line of unread) c.conflicts.push(`another date line couldn't be read: "${line.slice(0, 120)}"`);
  return { candidates, next: [], recognized: true };
}
