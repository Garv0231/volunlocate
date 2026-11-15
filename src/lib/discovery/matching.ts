import { withoutQuery } from "@/lib/discovery/html";
import type { Candidate, DuplicateMatch } from "@/lib/discovery/types";
import { dateKey } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// Duplicate detection. The aim is to never list the same opportunity twice (it may
// appear on several pages, or get a slightly different title) without merging
// things that are genuinely different: two projects in the same park on the same
// morning, or the same project on two different dates.
//
// In order, two entries are the same opportunity when:
// 1. they have the same page (URL, ignoring the query string) and, for dated
//    events, the same date. A different title on the same page is a rename;
// 2. they're by the same organizer, on the same date, start within 30 minutes of
//    each other (or one has no confirmed time), and their titles are nearly the
//    same: at most about one meaningful word added or dropped (see SAME_TITLE).
// Similar titles on different dates are a series, not duplicates. Different
// organizers never match on title alone.

const STOP = new Set(["the", "a", "an", "in", "at", "on", "of", "for", "and", "with", "to", "day", "event", "volunteer", "volunteers", "volunteering", "opportunity"]);

/** Lowercase words of a title without punctuation, filler words or trailing numbering. */
export function titleWords(title: string): string[] {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    // "Clean Up", "Clean-Up" and "Cleanup" are one word.
    .replace(/\bclean up\b/g, "cleanup")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w));
}

/** 0 to 1: shared words over all words (Jaccard). 1 for identical word sets. */
export function titleSimilarity(a: string, b: string): number {
  const x = new Set(titleWords(a));
  const y = new Set(titleWords(b));
  if (x.size === 0 || y.size === 0) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared);
}

/**
 * How alike two titles must be to count as the same event. Deliberately high: a
 * title may gain or lose one word ("PLANTLANTA: Tree Planting in Candler Park"),
 * but "Tree Planting in Candler Park" and "Tree Planting in Grant Park" (0.6) are
 * two different projects on the same morning and must never be merged.
 */
export const SAME_TITLE = 0.75;

const organizerKey = (name: string) => titleWords(name).join(" ");

/** What two entries are compared on, whether they're catalog listings or candidates. */
export interface Comparable {
  id: string;
  title: string;
  organizer: string;
  kind: "event" | "ongoing";
  /** Page URLs that identify it (sign-up page, source page), without query strings. */
  pages: string[];
  startsAt: string | null;
  timeConfirmed: boolean;
  timeZone: string;
}

export function comparableListing(o: Opportunity): Comparable {
  return {
    id: o.id,
    title: o.title,
    organizer: o.organizer,
    kind: o.kind,
    pages: [...new Set([withoutQuery(o.signup.url), withoutQuery(o.sourceUrl)])],
    startsAt: o.kind === "event" ? o.startsAt : null,
    timeConfirmed: o.kind === "event" ? o.timeConfirmed : false,
    timeZone: o.timeZone,
  };
}

export function comparableCandidate(c: Candidate, organizer: string, timeZone: string): Comparable {
  return {
    id: c.key,
    title: c.title,
    organizer,
    kind: c.kind,
    pages: [...new Set([withoutQuery(c.url), ...(c.signupUrl ? [withoutQuery(c.signupUrl)] : [])])],
    startsAt: c.startsAt,
    timeConfirmed: c.timeConfirmed,
    timeZone,
  };
}

const day = (x: Comparable) => (x.startsAt ? dateKey(new Date(x.startsAt), x.timeZone) : null);

/**
 * The existing entry this one duplicates, if any. `shared` lists pages that many
 * different opportunities legitimately share (an organization's one sign-up
 * calendar), which therefore identify nothing.
 */
export function findDuplicate(candidate: Comparable, existing: Comparable[], shared: ReadonlySet<string> = new Set()): DuplicateMatch | null {
  const cDay = day(candidate);
  for (const other of existing) {
    if (other.kind !== candidate.kind) continue;
    const oDay = day(other);
    const sameDay = candidate.kind === "ongoing" || (cDay !== null && cDay === oDay);
    if (!sameDay) continue;

    const page = candidate.pages.find((p) => !shared.has(p) && other.pages.includes(p));
    if (page) {
      const renamed = titleSimilarity(candidate.title, other.title) < 1;
      return {
        ofId: other.id,
        ofTitle: other.title,
        how: candidate.kind === "event" ? `same page and date (${page}, ${cDay})` : `same page (${page})`,
        renamed,
      };
    }

    if (organizerKey(candidate.organizer) !== organizerKey(other.organizer)) continue;
    const similarity = titleSimilarity(candidate.title, other.title);
    if (similarity < SAME_TITLE) continue;
    if (candidate.kind === "event" && candidate.timeConfirmed && other.timeConfirmed && candidate.startsAt && other.startsAt) {
      // The same project run twice in one day (morning and afternoon) is two events.
      const gap = Math.abs(Date.parse(candidate.startsAt) - Date.parse(other.startsAt));
      if (gap > 30 * 60_000) continue;
    }
    return {
      ofId: other.id,
      ofTitle: other.title,
      how:
        candidate.kind === "event"
          ? `same organizer and date (${cDay}) with a ${similarity === 1 ? "matching" : "very similar"} title`
          : `same organizer with a ${similarity === 1 ? "matching" : "very similar"} title`,
      renamed: similarity < 1,
    };
  }
  return null;
}
