import { MEALS_BY_GRACE_CALENDAR } from "@/data/source-checks";
import type { FetchOutcome } from "@/lib/source-check/fetcher";
import { htmlToText } from "@/lib/source-check/text";
import { addDays, dateKey } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// Reads the public Meals by Grace calendar (one page) and decides, per listing,
// whether upcoming shifts are open or full. Deliberately strict: anything it
// can't classify with certainty makes the result inconclusive, and an
// inconclusive result never changes a listing.

export type ShiftState = "register" | "full" | "none" | "ambiguous";

export interface CalendarShift {
  /** Lowercased shift name, e.g. "sunday service" or "pantry service am". */
  name: string;
  /** "YYYY-MM-DD". */
  date: string;
  state: ShiftState;
}

export type CalendarParse = { ok: true; shifts: CalendarShift[] } | { ok: false; reason: string };

const ENTRY = '<div class="divent">';
// "Sunday Service - 10/25/2026" or "Volunteer @ Grace Restored Thrift Store 10/24/26"
const NAME_AND_DATE = /^(.*?)\s+(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/;
const REGISTER = /<a\b[^>]*href="NewRegister\.aspx\?evtkey=\d+"[^>]*>(?:\s*<[^>]+>)*\s*Register to Serve\s*</i;
const FULL = /<b>\s*FULL\s*<\/b>/i;

/**
 * The calendar shows one month at a time, so "every upcoming shift is full" is only
 * meaningful when enough of the future is visible. Below this, "full" is inconclusive.
 */
export const FULL_MIN_VISIBLE_DAYS = 14;

/** Whether year/month/day form a real calendar date (rejects e.g. February 31). */
function isRealDate(year: number, month: number, day: number): boolean {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** Splits the calendar into shift entries. Fails when the page doesn't have the expected layout. */
export function parseCalendar(html: string): CalendarParse {
  const start = html.search(/<table\b[^>]*class="calendar"/i);
  if (start < 0) return { ok: false, reason: "calendar table not found (layout changed?)" };
  const end = html.indexOf("</table>", start);
  if (end < 0) return { ok: false, reason: "calendar table isn't closed (malformed page)" };
  const table = html.slice(start, end);
  const chunks = table.split(ENTRY).slice(1);
  if (chunks.length === 0) return { ok: false, reason: "no shifts found on the calendar (layout changed?)" };

  const shifts: CalendarShift[] = [];
  for (const raw of chunks) {
    // Each cell may end with a "Registration Deadline" list that repeats shift names.
    const chunk = raw.split(/<\/td>|Registration Deadline/i)[0];
    const match = NAME_AND_DATE.exec(htmlToText(chunk));
    if (!match) return { ok: false, reason: "a shift without a recognizable name and date (layout changed?)" };
    const [, rawName, month, day, year] = match;
    const fullYear = year.length === 2 ? `20${year}` : year;
    if (!isRealDate(Number(fullYear), Number(month), Number(day))) {
      return { ok: false, reason: `a shift with an impossible date (${month}/${day}/${year})` };
    }
    const date = `${fullYear}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    const register = REGISTER.test(chunk);
    const full = FULL.test(chunk);
    const otherStatus = /<a\b|<b>/i.test(chunk.replace(REGISTER, "").replace(FULL, ""));
    const state: ShiftState =
      register && !full && !otherStatus
        ? "register"
        : full && !register && !otherStatus
          ? "full"
          : !register && !full && !otherStatus
            ? "none"
            : "ambiguous";
    shifts.push({ name: rawName.replace(/[\s-]+$/, "").trim(), date, state });
  }
  return { ok: true, shifts };
}

export type CalendarVerdict =
  | { kind: "observed"; status: "open" | "full"; detail: string; open: number; full: number }
  | {
      kind: "inconclusive";
      reason: string;
      /** The same finding in plain words for students. */
      studentReason: string;
    };

const STUDENT_REASONS = {
  none: "the calendar showed no upcoming shifts for this role.",
  unclear: "the calendar didn't clearly show whether upcoming shifts were open.",
  shortFull: "every shift on the calendar was full, and later dates weren't posted yet.",
  layout: "the calendar page didn't show shifts in the expected format.",
};

/**
 * The availability one listing's upcoming shifts show. Shifts on or before today
 * (Eastern Time) are ignored: today's registration deadline may already have passed.
 * - open: at least one upcoming shift clearly shows "Register to Serve"
 * - full: every upcoming shift clearly shows "FULL", and the calendar shows at least
 *   FULL_MIN_VISIBLE_DAYS beyond today (measured to the last shift date on the page)
 * - anything else (no upcoming shifts, a shift with no or unexpected status, too
 *   little of the future visible to call it full): inconclusive
 */
export function verdictFor(
  listing: (typeof MEALS_BY_GRACE_CALENDAR.listings)[number],
  shifts: CalendarShift[],
  now: Date,
  timeZone: string,
): CalendarVerdict {
  const today = dateKey(now, timeZone);
  const upcoming = shifts.filter((s) => listing.names.test(s.name) && s.date > today);
  if (upcoming.length === 0) {
    return { kind: "inconclusive", reason: `no upcoming ${listing.shifts} on the calendar`, studentReason: STUDENT_REASONS.none };
  }
  const unclear = upcoming.filter((s) => s.state === "ambiguous" || s.state === "none");
  if (unclear.length) {
    return {
      kind: "inconclusive",
      reason: `${unclear.length} upcoming ${listing.shifts} show neither a clear "Register to Serve" link nor "FULL"`,
      studentReason: STUDENT_REASONS.unclear,
    };
  }
  const open = upcoming.filter((s) => s.state === "register").length;
  const full = upcoming.length - open;
  if (open > 0) {
    return {
      kind: "observed",
      status: "open",
      detail: `The Meals by Grace calendar showed upcoming ${listing.shifts} open for registration.`,
      open,
      full,
    };
  }
  const lastVisible = shifts.reduce((max, s) => (s.date > max ? s.date : max), today);
  if (lastVisible < addDays(today, FULL_MIN_VISIBLE_DAYS)) {
    return {
      kind: "inconclusive",
      reason: `all ${full} visible upcoming ${listing.shifts} are FULL, but the calendar only shows shifts through ${lastVisible}, less than ${FULL_MIN_VISIBLE_DAYS} days ahead, so later shifts may be open`,
      studentReason: STUDENT_REASONS.shortFull,
    };
  }
  return {
    kind: "observed",
    status: "full",
    detail: `All upcoming ${listing.shifts.replace(/ \(.*\)$/, "")} on the Meals by Grace calendar were marked FULL. Check the calendar in case a spot opens up.`,
    open,
    full,
  };
}

/** Verdicts for every Meals by Grace listing from one fetch of the calendar. */
export function evaluateCalendar(
  page: FetchOutcome,
  catalog: Opportunity[],
  now: Date,
): { listingId: string; verdict: CalendarVerdict | { kind: "failed"; page: Extract<FetchOutcome, { ok: false }> } }[] {
  const listings = MEALS_BY_GRACE_CALENDAR.listings.filter((l) => catalog.some((o) => o.id === l.listingId));
  if (!page.ok) return listings.map((l) => ({ listingId: l.listingId, verdict: { kind: "failed", page } }));
  const parsed = parseCalendar(page.text);
  return listings.map((l) => {
    if (!parsed.ok) {
      return { listingId: l.listingId, verdict: { kind: "inconclusive", reason: parsed.reason, studentReason: STUDENT_REASONS.layout } };
    }
    const timeZone = catalog.find((o) => o.id === l.listingId)!.timeZone;
    return { listingId: l.listingId, verdict: verdictFor(l, parsed.shifts, now, timeZone) };
  });
}
