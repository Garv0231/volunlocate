import { MEALS_BY_GRACE_CALENDAR } from "@/data/source-checks";
import type { FetchOutcome } from "@/lib/source-check/fetcher";
import { htmlToText } from "@/lib/source-check/text";
import { addDays, dateKey } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// Reads the public Meals by Grace calendar (one page) and decides, per listing,
// whether upcoming shifts are open or full. Deliberately strict: anything it
// can't classify with certainty makes the result inconclusive, and an
// inconclusive result never changes a listing. The one leniency: an entry that
// can't be read at all is skipped when it can't be one of a listing's shifts, so
// an unrelated event with an odd title doesn't block every listing.

export type ShiftState = "register" | "full" | "none" | "ambiguous";

export interface CalendarShift {
  /** Lowercased shift name, e.g. "sunday service" or "pantry service am". */
  name: string;
  /** "YYYY-MM-DD". */
  date: string;
  state: ShiftState;
}

/**
 * A calendar entry without a recognizable name and date. It isn't a shift we can
 * judge, but it might be one of a listing's shifts, so it's kept (see verdictFor).
 */
export interface UnreadableEntry {
  /** The entry's text, lowercased, e.g. "gobble wobble 5k volunteer @ halycyon 2026/11/26 7:00 am …". */
  text: string;
  problem: string;
}

export type CalendarParse =
  | { ok: true; shifts: CalendarShift[]; unreadable: UnreadableEntry[] }
  | { ok: false; reason: string };

const ENTRY = '<div class="divent">';
// "Sunday Service - 10/25/2026" or "Volunteer @ Grace Restored Thrift Store 10/24/26"
const NAME_AND_DATE = /^(.*?)\s+(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/;
const REGISTER = /<a\b[^>]*href="NewRegister\.aspx\?evtkey=\d+"[^>]*>(?:\s*<[^>]+>)*\s*Register to Serve\s*</i;
const FULL = /<b>\s*FULL\s*<\/b>/i;
// "Signup to Sponsor" (added November 2026) links back to the calendar for sponsoring
// a meal; it isn't volunteer registration, so it doesn't change a shift's status.
const SPONSOR = /<a\b[^>]*href="Calendar\.aspx\?evtkey=\d+"[^>]*>(?:\s*<[^>]+>)*\s*Signup to Sponsor\s*(?:<\/[^>]+>\s*)*<\/a>/i;

/**
 * One-off events sometimes have irregular titles (a date with no space before it, or
 * "2026/11/26"). Those entries are skipped unless they could be a listing's shifts.
 * If more than this share of entries can't be read, the page layout has likely changed.
 */
export const MAX_UNREADABLE_SHARE = 0.25;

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

/**
 * Splits the calendar into shift entries. Entries without a recognizable name and date
 * are returned as `unreadable` rather than guessed at. Fails when the page doesn't have
 * the expected layout.
 */
export function parseCalendar(html: string): CalendarParse {
  const start = html.search(/<table\b[^>]*class="calendar"/i);
  if (start < 0) return { ok: false, reason: "calendar table not found (layout changed?)" };
  const end = html.indexOf("</table>", start);
  if (end < 0) return { ok: false, reason: "calendar table isn't closed (malformed page)" };
  const table = html.slice(start, end);
  const chunks = table.split(ENTRY).slice(1);
  if (chunks.length === 0) return { ok: false, reason: "no shifts found on the calendar (layout changed?)" };

  const shifts: CalendarShift[] = [];
  const unreadable: UnreadableEntry[] = [];
  for (const raw of chunks) {
    // Each cell may end with a "Registration Deadline" list that repeats shift names.
    const chunk = raw.split(/<\/td>|Registration Deadline/i)[0];
    const text = htmlToText(chunk);
    const match = NAME_AND_DATE.exec(text);
    if (!match) {
      unreadable.push({ text, problem: "a shift without a recognizable name and date" });
      continue;
    }
    const [, rawName, month, day, year] = match;
    const fullYear = year.length === 2 ? `20${year}` : year;
    if (!isRealDate(Number(fullYear), Number(month), Number(day))) {
      unreadable.push({ text, problem: `a shift with an impossible date (${month}/${day}/${year})` });
      continue;
    }
    const date = `${fullYear}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    const status = chunk.replace(SPONSOR, "");
    const register = REGISTER.test(status);
    const full = FULL.test(status);
    const otherStatus = /<a\b|<b>/i.test(status.replace(REGISTER, "").replace(FULL, ""));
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
  if (unreadable.length > chunks.length * MAX_UNREADABLE_SHARE) {
    return {
      ok: false,
      reason: `${unreadable.length} of ${chunks.length} calendar entries couldn't be read, e.g. ${unreadable[0].problem} (layout changed?)`,
    };
  }
  return { ok: true, shifts, unreadable };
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
 *   little of the future visible to call it full, or an unreadable entry that might
 *   be one of this listing's shifts): inconclusive
 */
export function verdictFor(
  listing: (typeof MEALS_BY_GRACE_CALENDAR.listings)[number],
  shifts: CalendarShift[],
  now: Date,
  timeZone: string,
  unreadable: UnreadableEntry[] = [],
): CalendarVerdict {
  const maybeOurs = unreadable.filter((e) => listing.mentions.test(e.text));
  if (maybeOurs.length) {
    return {
      kind: "inconclusive",
      reason: `${maybeOurs.length} calendar ${maybeOurs.length === 1 ? "entry" : "entries"} that may be ${listing.shifts} couldn't be read (${maybeOurs[0].problem}: "${maybeOurs[0].text.slice(0, 80)}")`,
      studentReason: STUDENT_REASONS.layout,
    };
  }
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
      // Stable wording that claims only what "open" means here; counts and shift
      // names change daily and are in the run report instead.
      detail: `The Meals by Grace calendar showed at least one upcoming ${listing.shift} open for registration.`,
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
    return { listingId: l.listingId, verdict: verdictFor(l, parsed.shifts, now, timeZone, parsed.unreadable) };
  });
}
