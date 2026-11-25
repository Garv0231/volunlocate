import { MANUAL_DETAILS, manualAvailabilityReason, MEALS_BY_GRACE_CALENDAR, PHRASE_CHECKS, type PhraseCheck } from "@/data/source-checks";
import { AVAILABILITY_FRESH_DAYS, availabilityView, checkedDate } from "@/lib/availability";
import { eventEnd, isCurrent, REVERIFY_AFTER_DAYS } from "@/lib/opportunities";
import type { FetchFailureKind, FetchOutcome } from "@/lib/source-check/fetcher";
import { evaluateCalendar } from "@/lib/source-check/meals-by-grace";
import { containsPhrase, htmlToText, normalizeText } from "@/lib/source-check/text";
import {
  isValidObservation,
  observationSupersedes,
  type SourceStatusEntry,
  type SourceStatusFile,
} from "@/lib/source-status";
import { formatLongDate, zonedParts } from "@/lib/time";
import type { AvailabilityStatus, DatedOpportunity, Opportunity } from "@/lib/types";

// The automatic catalog check: fetch permitted official pages, look for the
// evidence each listing depends on, and record only what the evidence supports.
// Everything here is pure except the injected `get`, so it's tested with mocks.

export interface PageGetter {
  get(url: string): Promise<FetchOutcome>;
}

/** What one page showed for one listing. */
export type ListingCheck =
  | {
      listingId: string;
      source: string;
      url: string;
      outcome: "checked";
      detailsConfirmed: boolean;
      /** The availability status the page proved, or null when it doesn't state one / evidence was missing. */
      availabilityConfirmed: AvailabilityStatus | null;
      /** Availability read from a sign-up calendar; may differ from the catalog's status. */
      availabilityObserved?: { status: "open" | "full"; detail: string; summary: string } | null;
      /** Why a person should look, when the page couldn't be read with certainty. */
      reviewReason?: string;
      /**
       * The page was read, but its evidence doesn't support the listing's current
       * availability status (in plain words for students). Never set by a failed request.
       */
      availabilityUnsupported?: string;
      /** Expected evidence that wasn't on the page. Non-empty means a person should look. */
      missing: string[];
      redirectedTo: string | null;
    }
  | { listingId: string; source: string; url: string; outcome: "failed"; kind: FetchFailureKind; message: string };

const TREES_ATLANTA_EVENT = /^https:\/\/www\.treesatlanta\.org\/get-involved\/events\/[A-Za-z0-9-]+$/;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function clockLabel(date: Date, timeZone: string): string {
  const { hour, minute } = zonedParts(date, timeZone);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}${minute ? `:${String(minute).padStart(2, "0")}` : ""}${hour < 12 ? "am" : "pm"}`;
}

/** The date-and-time line Trees Atlanta prints under an event title, e.g. "Sat Nov 07 | 9am-12pm". */
export function treesAtlantaWhen(event: DatedOpportunity): { label: string; pattern: RegExp } {
  const start = new Date(event.startsAt);
  const p = zonedParts(start, event.timeZone);
  const weekday = WEEKDAYS[new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()];
  const time = event.endsAt
    ? `${clockLabel(start, event.timeZone)}-${clockLabel(new Date(event.endsAt), event.timeZone)}`
    : clockLabel(start, event.timeZone);
  const month = MONTHS[p.month - 1];
  return {
    label: `${weekday} ${month} ${String(p.day).padStart(2, "0")} | ${time}`,
    // The day may or may not be zero-padded.
    pattern: new RegExp(`${weekday} ${month} 0?${p.day} \\| ${time}`.toLowerCase()),
  };
}

/** Checks to run this time: phrase checks plus every current Trees Atlanta event page. */
export function plannedChecks(catalog: Opportunity[], now: Date) {
  const current = new Set(catalog.filter((o) => isCurrent(o, now)).map((o) => o.id));
  const phrase = PHRASE_CHECKS.map((c) => ({ ...c, listingIds: c.listingIds.filter((id) => current.has(id)) })).filter(
    (c) => c.listingIds.length > 0,
  );
  const trees = catalog.filter(
    (o): o is DatedOpportunity => o.kind === "event" && current.has(o.id) && TREES_ATLANTA_EVENT.test(o.sourceUrl),
  );
  return { phrase, trees };
}

function redirectedTo(page: Extract<FetchOutcome, { ok: true }>): string | null {
  return page.finalUrl !== page.url ? page.finalUrl : null;
}

export function evaluatePhraseCheck(check: PhraseCheck, page: FetchOutcome, catalog: Opportunity[]): ListingCheck[] {
  return check.listingIds.map((listingId): ListingCheck => {
    if (!page.ok) {
      return { listingId, source: check.name, url: check.url, outcome: "failed", kind: page.kind, message: page.message };
    }
    const text = htmlToText(page.text);
    const missing = check.details.filter((p) => !containsPhrase(text, p));
    const detailsConfirmed = missing.length === 0;
    let availabilityConfirmed: AvailabilityStatus | null = null;
    let availabilityUnsupported: string | undefined;
    if (check.availability) {
      const absent = check.availability.phrases.filter((p) => !containsPhrase(text, p));
      const listing = catalog.find((o) => o.id === listingId);
      if (absent.length) {
        missing.push(...absent);
        // Only about the status this check exists to confirm; a status changed by
        // hand since isn't undermined by this check's wording.
        if (listing?.availability.status === check.availability.status) {
          availabilityUnsupported = "the organization's page no longer showed the wording this status was based on.";
        }
      } else if (listing && listing.availability.status !== check.availability.status) {
        missing.push(
          `catalog says "${listing.availability.status}" but this check proves "${check.availability.status}"; update one of them`,
        );
      } else {
        availabilityConfirmed = check.availability.status;
      }
    }
    return {
      listingId,
      source: check.name,
      url: check.url,
      outcome: "checked",
      detailsConfirmed,
      availabilityConfirmed,
      availabilityUnsupported,
      missing,
      redirectedTo: redirectedTo(page),
    };
  });
}

export function evaluateTreesAtlanta(event: DatedOpportunity, page: FetchOutcome): ListingCheck {
  const base = { listingId: event.id, source: "Trees Atlanta event page", url: event.sourceUrl };
  if (!page.ok) return { ...base, outcome: "failed", kind: page.kind, message: page.message };
  const text = htmlToText(page.text);
  const missing: string[] = [];
  if (!containsPhrase(text, event.title)) missing.push(`title "${event.title}"`);
  const when = treesAtlantaWhen(event);
  if (!when.pattern.test(text)) missing.push(`date and time "${when.label}"`);
  if (/\bcancel+ed\b/.test(normalizeText(text))) missing.push("page mentions a cancellation");
  return {
    ...base,
    outcome: "checked",
    detailsConfirmed: missing.length === 0,
    availabilityConfirmed: null,
    missing,
    redirectedTo: redirectedTo(page),
  };
}

/** Fetch every planned page once (pages shared by several listings are fetched once). */
export async function runChecks(catalog: Opportunity[], getter: PageGetter, now: Date): Promise<ListingCheck[]> {
  const { phrase, trees } = plannedChecks(catalog, now);
  const pages = new Map<string, FetchOutcome>();
  const page = async (url: string) => {
    if (!pages.has(url)) pages.set(url, await getter.get(url));
    return pages.get(url)!;
  };
  const results: ListingCheck[] = [];
  for (const check of phrase) results.push(...evaluatePhraseCheck(check, await page(check.url), catalog));
  for (const event of trees) results.push(evaluateTreesAtlanta(event, await page(event.sourceUrl)));
  const calendarListings = catalog.filter(
    (o) => isCurrent(o, now) && MEALS_BY_GRACE_CALENDAR.listings.some((l) => l.listingId === o.id),
  );
  if (calendarListings.length) {
    const url = MEALS_BY_GRACE_CALENDAR.url;
    for (const { listingId, verdict } of evaluateCalendar(await page(url), calendarListings, now)) {
      const base = { listingId, source: "Meals by Grace calendar", url };
      if (verdict.kind === "failed") {
        results.push({ ...base, outcome: "failed", kind: verdict.page.kind, message: verdict.page.message });
        continue;
      }
      const fetched = pages.get(url)!;
      results.push({
        ...base,
        outcome: "checked",
        detailsConfirmed: false,
        availabilityConfirmed: null,
        availabilityObserved:
          verdict.kind === "observed"
            ? {
                status: verdict.status,
                detail: verdict.detail,
                summary: `${verdict.open} upcoming open, ${verdict.full} full`,
              }
            : null,
        reviewReason:
          verdict.kind === "inconclusive"
            ? `${verdict.reason}. The last reliable status is kept as history and shown as "Openings not confirmed".`
            : undefined,
        availabilityUnsupported: verdict.kind === "inconclusive" ? verdict.studentReason : undefined,
        missing: [],
        redirectedTo: fetched.ok ? redirectedTo(fetched) : null,
      });
    }
  }
  return results;
}

/**
 * Re-confirmations are written only once a timestamp is a third of the way to
 * going stale, so daily runs don't rewrite the file (and open a PR) every day.
 */
export const REFRESH_FRACTION = 1 / 3;
const DAY_MS = 24 * 60 * 60 * 1000;

function ageDays(timestamp: string | null, now: Date): number {
  return timestamp ? (now.getTime() - checkedDate(timestamp).getTime()) / DAY_MS : Infinity;
}

/** A whole-second ISO 8601 UTC timestamp. */
export function isoTimestamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/**
 * The new source-status file. Only successful checks with complete evidence
 * move timestamps forward; failures and missing evidence leave everything as it
 * was. Entries for listings no longer in the catalog are dropped. Deterministic:
 * the same inputs always produce the same output.
 */
export function applyChecks(
  catalog: Opportunity[],
  previous: SourceStatusFile,
  checks: ListingCheck[],
  now: Date,
  withStatus: (o: Opportunity, entry: SourceStatusEntry | undefined) => Opportunity,
): SourceStatusFile {
  const stamp = isoTimestamp(now);
  const listings: Record<string, SourceStatusEntry> = {};
  for (const o of catalog) {
    const entry: SourceStatusEntry = { ...previous.listings[o.id] };
    const effective = withStatus(o, previous.listings[o.id]);
    // Shown as "Openings not confirmed" after an earlier check couldn't confirm it.
    const wasUnconfirmed = Boolean(effective.availability.unconfirmedAt);
    for (const c of checks.filter((x) => x.listingId === o.id && x.outcome === "checked")) {
      if (c.outcome !== "checked") continue;
      if (c.detailsConfirmed && ageDays(effective.lastVerifiedAt, now) >= REVERIFY_AFTER_DAYS * REFRESH_FRACTION) {
        entry.detailsVerifiedAt = stamp;
      }
      const observed = c.availabilityObserved;
      if (observed) {
        // A changed status is written at once; the same status follows the refresh rule.
        const window = AVAILABILITY_FRESH_DAYS[observed.status][o.kind];
        // An unconfirmed status that's supported again is re-confirmed at once. So is a
        // stored observation whose wording this check would no longer write (the wording
        // is fixed per status, so this can't rewrite the file every day).
        const rewordedObservation = Boolean(entry.availability?.detail) && entry.availability?.detail !== observed.detail;
        if (
          observed.status !== effective.availability.status ||
          wasUnconfirmed ||
          rewordedObservation ||
          ageDays(effective.availability.checkedAt, now) >= window * REFRESH_FRACTION
        ) {
          entry.availability = { status: observed.status, confirmedAt: stamp, detail: observed.detail };
          delete entry.unconfirmed;
        }
      }
      const status = c.availabilityConfirmed;
      if (status && status !== "unverified" && status === o.availability.status) {
        const window = AVAILABILITY_FRESH_DAYS[status][o.kind];
        if (wasUnconfirmed || ageDays(effective.availability.checkedAt, now) >= window * REFRESH_FRACTION) {
          entry.availability = { status, confirmedAt: stamp };
          delete entry.unconfirmed;
        }
      }
      // The page was read but doesn't support the current status: stop presenting it
      // as current. The status and its date are kept; nothing is refreshed or guessed.
      // The first such check's time is kept, so repeated runs don't churn.
      if (c.availabilityUnsupported && effective.availability.status !== "unverified" && !wasUnconfirmed) {
        entry.unconfirmed = { status: effective.availability.status, since: stamp, reason: c.availabilityUnsupported };
      }
    }
    // Drop a confirmation for a status the catalog no longer has, an observation
    // that a newer hand check in the catalog has superseded, and an observation with
    // a status observations can't set (e.g. from a hand-edited file).
    const kept = entry.availability;
    if (kept && !kept.detail && kept.status !== o.availability.status) delete entry.availability;
    if (
      kept?.detail &&
      (!isValidObservation(kept.status) ||
        !observationSupersedes(kept.confirmedAt, o.availability.checkedAt, o.timeZone))
    ) {
      delete entry.availability;
    }
    // Drop an "unconfirmed" marker that no longer applies: the status changed, a newer
    // confirmation or hand check exists, or the marker is malformed.
    if (entry.unconfirmed) {
      const shown = withStatus(o, { ...entry, unconfirmed: undefined }).availability;
      const { status: markedStatus, since, reason } = entry.unconfirmed;
      if (
        shown.status === "unverified" ||
        markedStatus !== shown.status ||
        !reason?.trim() ||
        !observationSupersedes(since, shown.checkedAt, o.timeZone)
      ) {
        delete entry.unconfirmed;
      }
    }
    if (entry.detailsVerifiedAt || entry.availability || entry.unconfirmed) {
      listings[o.id] = {
        ...(entry.detailsVerifiedAt ? { detailsVerifiedAt: entry.detailsVerifiedAt } : {}),
        ...(entry.availability ? { availability: entry.availability } : {}),
        ...(entry.unconfirmed ? { unconfirmed: entry.unconfirmed } : {}),
      };
    }
  }
  const sorted = Object.fromEntries(Object.entries(listings).sort(([a], [b]) => a.localeCompare(b)));
  return { listings: sorted };
}

export function serializeStatus(file: SourceStatusFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export interface CheckReport {
  /** Something a person should do: evidence changed, link broken, event expired, status stale. */
  actions: string[];
  /** Couldn't check this time; nothing was changed because of it. */
  warnings: string[];
  /** Confirmed on the official page this run. */
  confirmed: string[];
  /** Timestamps written to source-status.json this run. */
  updates: string[];
  /** Listings whose availability is only ever checked by hand, with the reason. */
  manualOnly: string[];
  /** Hand-checked statuses that stop being shown as current within HAND_CHECK_DUE_DAYS. */
  due: string[];
  markdown: string;
}

/** How far ahead the report lists hand-checked statuses that are about to go stale. */
export const HAND_CHECK_DUE_DAYS = 3;

/**
 * How far ahead the report warns that an ongoing role is about to be hidden because
 * its details haven't been re-verified. Two weeks, so there's time to check by hand:
 * until now the report only said so after the listing had already disappeared.
 */
export const DETAILS_DUE_DAYS = 14;

/**
 * When an ongoing role will be hidden for stale details, if that's within
 * DETAILS_DUE_DAYS. Null for dated events (they end by themselves), for roles
 * with no verification date (never hidden), and for ones already hidden.
 */
export function detailsDue(effective: Opportunity, now: Date): Date | null {
  if (effective.kind !== "ongoing" || !effective.lastVerifiedAt) return null;
  const hidden = new Date(checkedDate(effective.lastVerifiedAt).getTime() + REVERIFY_AFTER_DAYS * DAY_MS);
  if (hidden <= now || hidden.getTime() - now.getTime() > DETAILS_DUE_DAYS * DAY_MS) return null;
  return hidden;
}

/**
 * When a hand-checked status stops being shown as current, if that's within
 * HAND_CHECK_DUE_DAYS. Null when it isn't due: no checked status, already stale or
 * unconfirmed (reported elsewhere), or a dated event that ends before then. Only
 * reports; it never changes a status.
 */
export function handCheckDue(effective: Opportunity, now: Date): Date | null {
  const { status, checkedAt, unconfirmedAt } = effective.availability;
  if (status === "unverified" || checkedAt === null || unconfirmedAt) return null;
  const expires = new Date(checkedDate(checkedAt).getTime() + AVAILABILITY_FRESH_DAYS[status][effective.kind] * DAY_MS);
  if (expires <= now || expires.getTime() - now.getTime() > HAND_CHECK_DUE_DAYS * DAY_MS) return null;
  if (effective.kind === "event" && eventEnd(effective) <= expires) return null;
  return expires;
}

const FAILURE_LABEL: Record<FetchFailureKind, string> = {
  "robots-disallowed": "not permitted by robots.txt",
  blocked: "blocked by the site",
  "http-error": "page error",
  "rate-limited": "rate limited",
  network: "network error",
  timeout: "timed out",
  "redirect-error": "bad redirect",
  malformed: "unexpected response",
};

export function buildReport(
  catalog: Opportunity[],
  previous: SourceStatusFile,
  next: SourceStatusFile,
  checks: ListingCheck[],
  now: Date,
  withStatus: (o: Opportunity, entry: SourceStatusEntry | undefined) => Opportunity,
): CheckReport {
  const actions: string[] = [];
  const warnings: string[] = [];
  const confirmed: string[] = [];
  const updates: string[] = [];
  const manualOnly: string[] = [];
  const due: string[] = [];
  const detailsChecked = new Set([
    ...PHRASE_CHECKS.flatMap((c) => c.listingIds),
    ...catalog.filter((o) => TREES_ATLANTA_EVENT.test(o.sourceUrl)).map((o) => o.id),
  ]);
  const name = (id: string) => {
    const o = catalog.find((x) => x.id === id);
    return o ? `${o.title} (${o.organizer}, \`${id}\`)` : `\`${id}\``;
  };
  // Listings whose availability this run already flagged for review; a separate
  // "last confirmed ... now shown as Openings not confirmed" item would repeat it.
  const availabilityFlagged = new Set(
    checks.filter((c) => c.outcome === "checked" && c.reviewReason && c.availabilityUnsupported).map((c) => c.listingId),
  );

  for (const c of checks) {
    if (c.outcome === "failed") {
      const link = c.kind === "http-error" ? "Broken link? " : "";
      warnings.push(`${link}${name(c.listingId)}: couldn't check ${c.source} (${FAILURE_LABEL[c.kind]}: ${c.message}). Nothing was changed.`);
      continue;
    }
    if (c.redirectedTo) warnings.push(`${name(c.listingId)}: ${c.url} now redirects to ${c.redirectedTo}. Check that the link is still right.`);
    if (c.reviewReason) actions.push(`${name(c.listingId)}: ${c.source}: ${c.reviewReason} Review by hand.`);
    if (c.missing.length) {
      actions.push(`${name(c.listingId)}: ${c.source} no longer shows: ${c.missing.map((m) => `"${m}"`).join("; ")}. Review the listing by hand.`);
    }
    const parts = [
      c.detailsConfirmed ? "details" : null,
      c.availabilityConfirmed ? `availability (${c.availabilityConfirmed})` : null,
      c.availabilityObserved ? `availability "${c.availabilityObserved.status}" (${c.availabilityObserved.summary})` : null,
    ].filter(Boolean);
    if (parts.length) confirmed.push(`${name(c.listingId)}: ${parts.join(" and ")} confirmed on ${c.source}`);
  }

  for (const o of catalog) {
    const before = previous.listings[o.id];
    const after = next.listings[o.id];
    if (after?.detailsVerifiedAt && after.detailsVerifiedAt !== before?.detailsVerifiedAt) {
      updates.push(`${name(o.id)}: details re-verified ${after.detailsVerifiedAt}`);
    }
    if (after?.availability && after.availability.confirmedAt !== before?.availability?.confirmedAt) {
      const shownBefore = withStatus(o, before).availability.status;
      updates.push(
        shownBefore !== after.availability.status
          ? `${name(o.id)}: availability changed from "${shownBefore}" to "${after.availability.status}" (${after.availability.confirmedAt})`
          : `${name(o.id)}: "${after.availability.status}" re-confirmed ${after.availability.confirmedAt}`,
      );
    }
    if (after?.unconfirmed && after.unconfirmed.since !== before?.unconfirmed?.since) {
      updates.push(
        `${name(o.id)}: "${after.unconfirmed.status}" is no longer confirmed (${after.unconfirmed.reason.replace(/\.$/, "")}); the site shows "Openings not confirmed" and keeps the last confirmed date`,
      );
    } else if (before?.unconfirmed && !after?.unconfirmed) {
      updates.push(`${name(o.id)}: no longer marked unconfirmed (confirmed again, or superseded by a hand check)`);
    }
    if (o.kind === "event" && eventEnd(o) <= now) {
      // Discovered events live in collected.json, and the weekly discovery run removes them there.
      const remove =
        o.collectionMethod === "collected"
          ? "the next weekly discovery run removes it from src/data/collected.json, so nothing needs doing"
          : "remove it from catalog.ts";
      actions.push(`${name(o.id)}: ended ${isoTimestamp(eventEnd(o))}. It's hidden on the site; ${remove}.`);
      continue;
    }
    const effective = withStatus(o, after);
    if (!isCurrent(effective, now)) {
      actions.push(`${name(o.id)}: not re-verified for ${REVERIFY_AFTER_DAYS} days, so it's hidden. Re-check the source and update lastVerifiedAt.`);
      continue;
    }
    const view = availabilityView(effective, now);
    if (view.outdated && !availabilityFlagged.has(o.id)) {
      actions.push(`${name(o.id)}: "${effective.availability.status}" was last confirmed ${effective.availability.checkedAt} and is now shown as "Openings not confirmed". Re-check the sign-up page.`);
    }
    const reason = checks.some(
      (c) => c.listingId === o.id && c.outcome === "checked" && (c.availabilityConfirmed || c.availabilityObserved),
    )
      ? null
      : manualAvailabilityReason(o.signup.url);
    if (reason) manualOnly.push(`${name(o.id)}: ${reason}`);
    const dueAt = reason ? handCheckDue(effective, now) : null;
    if (dueAt) {
      const source = o.sourceUrl !== o.signup.url ? ` (official source: ${o.sourceUrl})` : "";
      due.push(
        `${name(o.id)}: "${view.label}", last confirmed ${view.checkedOn}. Shown as "Openings not confirmed" from ${formatLongDate(dueAt, o.timeZone)} unless re-checked. Check the official sign-up page: ${o.signup.url}${source}`,
      );
    }
    const hiddenAt = detailsDue(effective, now);
    if (hiddenAt) {
      due.push(
        `${name(o.id)}: its details were last verified ${effective.lastVerifiedAt}. It will be hidden from ${formatLongDate(hiddenAt, o.timeZone)} unless they're re-checked. Check ${o.sourceUrl} and update lastVerifiedAt in catalog.ts.`,
      );
    }
    if (!detailsChecked.has(o.id) && o.collectionMethod === "collected") {
      // Not hand-checked: found and re-read by the weekly discovery run.
      manualOnly.push(`${name(o.id)}: details come from the weekly discovery run (src/data/collected.json), not from this check.`);
    } else if (!detailsChecked.has(o.id)) {
      const why = MANUAL_DETAILS.find((m) => m.listingId === o.id)?.reason ?? "its official page isn't checked automatically.";
      manualOnly.push(`${name(o.id)}: details (ages, descriptions) are checked by hand; ${why}`);
    }
  }

  const section = (title: string, items: string[], empty: string) =>
    `### ${title} (${items.length})\n\n${items.length ? items.map((i) => `- ${i}`).join("\n") : `_${empty}_`}\n`;
  const okSources = new Set(checks.filter((c) => c.outcome === "checked").map((c) => c.url)).size;
  const allSources = new Set(checks.map((c) => c.url)).size;
  const latest = Object.values(next.listings)
    .flatMap((e) => [e.detailsVerifiedAt, e.availability?.confirmedAt])
    .filter((t): t is string => Boolean(t))
    .sort()
    .at(-1);
  const markdown = [
    `## Catalog check, ${isoTimestamp(now)}`,
    "",
    `Checked ${okSources} of ${allSources} official pages successfully. ${updates.length} update(s) to source-status.json; ${actions.length} item(s) need review; ${due.length} hand check(s) due; ${warnings.length} warning(s).`,
    "",
    `Most recent confirmation recorded in source-status.json: ${latest ?? "none yet"}.`,
    "",
    section("Needs review", actions, "Nothing needs review."),
    section(`Due for a hand check (openings within ${HAND_CHECK_DUE_DAYS} days, details within ${DETAILS_DUE_DAYS})`, due, "No hand checks due."),
    section("Warnings: couldn't check or link changed (nothing was changed)", warnings, "No warnings."),
    section("Written to source-status.json", updates, "No changes."),
    section("Confirmed on the official page", confirmed, "Nothing confirmed this run."),
    "<details><summary>Checked by hand only (" + manualOnly.length + ")</summary>\n",
    manualOnly.map((m) => `- ${m}`).join("\n"),
    "\n</details>\n",
  ].join("\n");
  return { actions, warnings, confirmed, updates, manualOnly, due, markdown };
}

/**
 * The commit message for a catalog check's changes to source-status.json: a subject
 * that counts them, then each change on its own line, so the file's history says
 * what was re-confirmed or changed without opening the run.
 */
export function catalogCommitMessage(updates: readonly string[], runUrl?: string): string {
  const subject = updates.length
    ? `Catalog check: ${updates.length} update${updates.length === 1 ? "" : "s"} to listing status`
    : "Catalog check: update listing status";
  const lines = [subject, ""];
  if (updates.length) {
    lines.push("Changes:", ...updates.map((u) => `- ${u.replace(/`/g, "").replace(/\s+/g, " ").replace(/[@#]/g, "$&​")}`), "");
  }
  if (runUrl) lines.push(`Automatic catalog check: ${runUrl}`, "");
  return `${lines.join("\n").trimEnd()}\n`;
}
