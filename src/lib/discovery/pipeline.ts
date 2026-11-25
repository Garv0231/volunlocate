import type { DiscoverySource, RoleWatch } from "@/data/discovery-sources";
import type { IgnoreRule } from "@/data/discovery-ignore";
import { buildListing, listingId } from "@/lib/discovery/build";
import { extractJsonLdEvents } from "@/lib/discovery/extract/jsonld";
import { extractEventPageText } from "@/lib/discovery/extract/event-page";
import { extractMecEventPage } from "@/lib/discovery/extract/mec";
import { extractTreesAtlantaCalendar } from "@/lib/discovery/extract/trees-atlanta";
import { extractWixEvents } from "@/lib/discovery/extract/wix";
import { withoutQuery } from "@/lib/discovery/html";
import { type Comparable, comparableCandidate, comparableListing, findDuplicate, SAME_TITLE, titleSimilarity } from "@/lib/discovery/matching";
import type {
  Candidate,
  CollectedEntry,
  CollectedFile,
  DiscoveryState,
  Extraction,
  Issue,
  Judged,
  SourceOutcome,
} from "@/lib/discovery/types";
import { relevance, resolveLocation, validateCandidate } from "@/lib/discovery/validate";
import { eventEnd } from "@/lib/opportunities";
import type { FetchOutcome } from "@/lib/source-check/fetcher";
import { htmlToLines } from "@/lib/source-check/text";
import { dateKey } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// The discovery run: read each source, judge every candidate, and work out the
// next collected.json and source-health state. Pure except for the injected page
// getter, so the whole thing is tested with saved pages.
//
// Safety rules that hold throughout:
// - A source that fails, is blocked, or changes shape changes nothing: its
//   existing listings stay exactly as they are, and the failure is reported.
// - A listing is removed only when it has ended, when the source itself marks it
//   cancelled, or when the source loaded completely on two runs in a row without it.
// - A "complete" read that's suddenly missing much of what the source carried
//   (MASS_MISSING) is treated as incomplete instead: a page that loads but lost
//   its listings must never empty the source two runs later.
// - Nothing is proposed with an unresolved question; those go to manual review.

/**
 * The circuit breaker for listings missing from a source that loaded completely:
 * when at least `min` of them, and more than `share` of the source's current
 * listings, are missing at once, the read is downgraded to incomplete. Nothing is
 * flagged or removed, and the source's health reports it for a person to check.
 * Ended events don't count: they're removed by date regardless.
 */
export const MASS_MISSING = { min: 3, share: 0.5 } as const;

export interface PageGetter {
  get(url: string): Promise<FetchOutcome>;
}

export interface DiscoveryInput {
  sources: DiscoverySource[];
  watches: RoleWatch[];
  ignore: IgnoreRule[];
  getter: PageGetter;
  /** The hand-curated catalog, to avoid proposing what's already listed. */
  curated: Opportunity[];
  collected: CollectedFile;
  state: DiscoveryState;
  now: Date;
  timeZone: string;
}

export interface SourceRun {
  source: Pick<DiscoverySource, "id" | "name" | "url" | "mode">;
  outcome: SourceOutcome;
  judged: Judged[];
}

export interface WatchRun {
  watch: Pick<RoleWatch, "id" | "name" | "url" | "organizer">;
  outcome: SourceOutcome;
  /** Program names on the page that aren't in the watch's known list. */
  unknown: string[];
}

export interface Removal {
  entry: CollectedEntry;
  reason: string;
}

export interface DiscoveryResult {
  runs: SourceRun[];
  watches: WatchRun[];
  collected: CollectedFile;
  state: DiscoveryState;
  removed: Removal[];
  /** Listings the source didn't show this run; removed if that happens again. */
  flaggedMissing: CollectedEntry[];
}

function extract(source: DiscoverySource, html: string, url: string, timeZone: string, now: Date): Extraction {
  switch (source.extractor) {
    case "trees-atlanta-calendar":
      return extractTreesAtlantaCalendar(html, url, source.id, timeZone, now);
    case "jsonld-events":
      return extractJsonLdEvents(html, url, source.id, timeZone);
    case "wix-events":
      return extractWixEvents(html, url, source.id);
  }
}

interface Gathered {
  outcome: SourceOutcome;
  candidates: Candidate[];
  /** Keys of everything the source showed, relevant or not (to tell "gone" from "filtered out"). */
  seenKeys: Set<string>;
  /** The latest start the listing reached when it was cut off by `maxPages`; null if it was read to the end. */
  horizon: number | null;
}

/** Reads a source's listing pages (and event pages, where configured). Never throws. */
async function gather(source: DiscoverySource, getter: PageGetter, timeZone: string, now: Date): Promise<Gathered> {
  const candidates = new Map<string, Candidate>();
  let pages = 0;
  let problem: string | null = null;
  let cutOff = false;
  const queue = [source.url];
  const visited = new Set<string>();
  while (queue.length && pages < source.maxPages) {
    const url = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);
    const page = await getter.get(url);
    if (!page.ok) {
      if (pages === 0) return { outcome: { status: "failed", kind: page.kind, message: page.message }, candidates: [], seenKeys: new Set(), horizon: null };
      problem = `page ${pages + 1} couldn't be read (${page.message})`;
      break;
    }
    const result = extract(source, page.text, page.finalUrl, timeZone, now);
    if (!result.recognized) {
      if (pages === 0) return { outcome: { status: "changed", reason: result.reason }, candidates: [], seenKeys: new Set(), horizon: null };
      problem = `page ${pages + 1}: ${result.reason}`;
      break;
    }
    pages += 1;
    for (const c of result.candidates) if (!candidates.has(c.key)) candidates.set(c.key, c);
    for (const next of result.next) if (!visited.has(next) && sameOrigin(next, source.url)) queue.push(next);
  }
  if (queue.some((u) => !visited.has(u))) cutOff = true;

  let all = [...candidates.values()];
  const starts = all.map((c) => (c.startsAt ? Date.parse(c.startsAt) : NaN)).filter((t) => !Number.isNaN(t));
  const horizon = cutOff && starts.length ? Math.max(...starts) : null;
  const seenKeys = new Set(all.map((c) => c.key));

  if (source.detail) {
    // Each relevant event's own page is read: for its full list of dates (when the
    // listing only shows the next few days), or for the description the listing
    // cuts short. Irrelevant events are never fetched.
    const relevant = all.filter((c) => relevance(c, source, timeZone) === null);
    const bases = [...new Set(relevant.map((c) => withoutQuery(c.url)))];
    const detailed: Candidate[] = [];
    const replaced = new Set<string>();
    for (const base of bases.slice(0, source.detail.max)) {
      const first = relevant.find((c) => withoutQuery(c.url) === base)!;
      // An event page is read at the address the calendar links, exactly.
      const page = await getter.get(source.detail.extractor === "event-page-text" ? first.url : base);
      if (!page.ok) {
        problem ??= `the page for "${first.title}" couldn't be read (${page.message})`;
        continue;
      }
      if (source.detail.extractor === "event-page-text") {
        const read = extractEventPageText(page.text, source.detail.contentClass, source.detail.endMarker);
        if (!read.recognized) {
          problem ??= `the page for "${first.title}": ${read.reason}`;
          continue;
        }
        // A page that isn't this event's (a redirect, a renamed event) adds nothing.
        const same = relevant.filter((c) => withoutQuery(c.url) === base && titleSimilarity(c.title, read.title) >= SAME_TITLE);
        if (!same.length) {
          problem ??= `the page for "${first.title}" is titled "${read.title.slice(0, 80)}", so it wasn't used`;
          continue;
        }
        replaced.add(base);
        for (const c of same) detailed.push({ ...c, text: `${c.text}\n${read.text}` });
        continue;
      }
      const result = extractMecEventPage(page.text, page.finalUrl, source.id, timeZone, now);
      if (!result.recognized) {
        problem ??= `the page for "${first.title}": ${result.reason}`;
        continue;
      }
      replaced.add(base);
      for (const c of result.candidates) {
        // The listing's description (with the organizer's role) is what marked it relevant.
        detailed.push({ ...c, text: `${first.text}\n${c.text}`, imageUrl: c.imageUrl ?? first.imageUrl });
        seenKeys.add(c.key);
      }
    }
    if (bases.length > source.detail.max) problem ??= `${bases.length - source.detail.max} more event page(s) weren't read this run`;
    all = [...all.filter((c) => !replaced.has(withoutQuery(c.url))), ...detailed];
  }

  const outcome: SourceOutcome = problem
    ? { status: "incomplete", pages, found: all.length, reason: problem }
    : { status: "ok", pages, found: all.length };
  return { outcome, candidates: all, seenKeys, horizon };
}

function sameOrigin(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

const byStart = (a: Candidate, b: Candidate) => (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9") || a.title.localeCompare(b.title);

/** Fields of a collected listing that the source can change, compared to report updates. */
const TRACKED = ["title", "startsAt", "endsAt", "timeConfirmed", "venueName", "address", "city", "lat", "lng", "locationPrecision", "locationSource", "locationNote", "minAge", "guardianRequiredUnder", "isCancelled"] as const;

function changedFields(before: Opportunity, after: Opportunity): string[] {
  const a = before as unknown as Record<string, unknown>;
  const b = after as unknown as Record<string, unknown>;
  const changed: string[] = TRACKED.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  if (before.signup.url !== after.signup.url) changed.push("sign-up link");
  if (before.availability.status !== after.availability.status) changed.push("availability");
  if ((before.image?.url ?? null) !== (after.image?.url ?? null)) changed.push("image");
  return changed;
}

const DAY_MS = 86_400_000;
/** Collected listings get a fresh "last verified" date at most this often, to avoid a weekly rewrite. */
const REVERIFY_DAYS = 30;

export async function runDiscovery(input: DiscoveryInput): Promise<DiscoveryResult> {
  const { sources, getter, curated, now, timeZone } = input;
  const today = dateKey(now, timeZone);
  const entries = new Map(input.collected.listings.map((e) => [e.discovery.key, { ...e, discovery: { ...e.discovery } }]));
  const removed: Removal[] = [];
  const flaggedMissing: CollectedEntry[] = [];
  const runs: SourceRun[] = [];
  const state: DiscoveryState = { sources: { ...input.state.sources } };

  // Pages that several listings legitimately share identify none of them.
  const pageUse = new Map<string, number>();
  for (const o of curated) for (const p of comparableListing(o).pages) pageUse.set(p, (pageUse.get(p) ?? 0) + 1);
  const shared = new Set([...pageUse].filter(([, n]) => n > 1).map(([p]) => p));

  for (const source of sources) {
    const gathered = await gather(source, getter, timeZone, now);
    const judged: Judged[] = [];
    // What new candidates are compared against: the curated catalog, every collected
    // listing, and candidates accepted earlier in this run.
    const accepted: Comparable[] = [];
    const takenIds = () => new Set([...curated.map((o) => o.id), ...[...entries.values()].map((e) => e.listing.id)]);

    for (const c of [...gathered.candidates].sort(byStart)) {
      const irrelevant = relevance(c, source, timeZone);
      if (irrelevant) {
        judged.push({ candidate: c, decision: { kind: "not-relevant", reason: irrelevant } });
        continue;
      }
      const ignored = input.ignore.find((rule) => rule.sourceId === source.id && rule.title.test(c.title));
      if (ignored) {
        judged.push({ candidate: c, decision: { kind: "ignored", reason: ignored.reason } });
        continue;
      }
      const issues = validateCandidate(c, source, timeZone, now);
      const rejects = issues.filter((i) => i.severity === "reject");
      const existing = entries.get(c.key);

      if (rejects.length) {
        // The source itself now says a listing we carry is cancelled: take it down.
        if (existing && rejects.some((i) => i.code === "cancelled")) {
          entries.delete(c.key);
          removed.push({ entry: existing, reason: "the source now marks it as cancelled" });
        }
        judged.push({ candidate: c, decision: { kind: "rejected", issues: rejects } });
        continue;
      }

      const others: Comparable[] = [
        ...curated.map(comparableListing),
        ...[...entries.values()].filter((e) => e.discovery.key !== c.key).map((e) => comparableListing(e.listing)),
        ...accepted,
      ];
      const me = comparableCandidate(c, source.organizer, timeZone);
      const duplicate = findDuplicate(me, others, shared);
      if (duplicate) {
        judged.push({ candidate: c, decision: { kind: "duplicate", match: duplicate } });
        continue;
      }

      const reviews: Issue[] = issues.filter((i) => i.severity === "review");
      const location = resolveLocation(c, source);
      const draft = reviews.length ? null : source.listing(c, location.venueName ?? location.name ?? "");
      if (typeof draft === "string") reviews.push({ code: "unknown-project-type", severity: "review", message: draft });
      if (reviews.length || !draft || typeof draft === "string") {
        // An existing listing whose source now raises a question is kept as it is, and flagged.
        judged.push({ candidate: c, decision: { kind: "review", issues: reviews } });
        if (existing) delete existing.discovery.missingSince;
        continue;
      }
      if (source.mode === "review-only" && !existing) {
        judged.push({
          candidate: c,
          decision: { kind: "review", issues: [{ code: "unknown-project-type", severity: "review", message: "this source is review-only: confirm it by hand before listing" }] },
        });
        continue;
      }

      const title = draft.title ?? c.title;
      const id = existing?.listing.id ?? listingId(c, source, title, timeZone, takenIds());
      const built = buildListing(c, source, draft, location, { id, today, timeZone });
      accepted.push(comparableListing(built.listing));

      if (!existing) {
        entries.set(c.key, { listing: built.listing, discovery: { sourceId: source.id, key: c.key, firstSeen: today } });
        judged.push({ candidate: c, decision: { kind: "proposed", listing: built.listing, fields: built.fields } });
        continue;
      }
      delete existing.discovery.missingSince;
      const changes = changedFields(existing.listing, built.listing);
      const verifiedAt = existing.listing.lastVerifiedAt ? Date.parse(`${existing.listing.lastVerifiedAt.slice(0, 10)}T12:00:00Z`) : 0;
      const stale = now.getTime() - verifiedAt >= REVERIFY_DAYS * DAY_MS;
      if (changes.length === 0 && !stale) {
        judged.push({ candidate: c, decision: { kind: "unchanged", id } });
        continue;
      }
      // Wording is only refreshed along with a real change, so it can't cause a rewrite by itself.
      existing.listing = changes.length ? built.listing : { ...existing.listing, lastVerifiedAt: today };
      judged.push({
        candidate: c,
        decision: { kind: "updated", listing: existing.listing, changes: changes.length ? changes : ["details re-verified"] },
      });
    }

    // Listings this source used to show and didn't this time. Only judged when the
    // source was read completely; a failure or a partial read proves nothing.
    if (gathered.outcome.status === "ok") {
      const carried = [...entries.values()].filter(
        (e) => e.discovery.sourceId === source.id && !(e.listing.kind === "event" && eventEnd(e.listing) <= now),
      );
      const absent = carried.filter((entry) => {
        if (gathered.seenKeys.has(entry.discovery.key)) return false;
        const start = entry.listing.kind === "event" ? Date.parse(entry.listing.startsAt) : NaN;
        // Beyond what the listing reached this run: not expected to be visible yet.
        return !(gathered.horizon !== null && !Number.isNaN(start) && start > gathered.horizon);
      });
      if (absent.length >= MASS_MISSING.min && absent.length > carried.length * MASS_MISSING.share) {
        gathered.outcome = {
          status: "incomplete",
          pages: gathered.outcome.pages,
          found: gathered.outcome.found,
          reason: `${absent.length} of the ${carried.length} listings it carries are missing at once, which looks like a page problem rather than ${absent.length} cancellations; nothing was flagged or removed`,
        };
      }
    }
    if (gathered.outcome.status === "ok") {
      for (const entry of [...entries.values()].filter((e) => e.discovery.sourceId === source.id)) {
        if (gathered.seenKeys.has(entry.discovery.key)) continue;
        const start = entry.listing.kind === "event" ? Date.parse(entry.listing.startsAt) : NaN;
        // Beyond what the listing reached this run: not expected to be visible yet.
        if (gathered.horizon !== null && !Number.isNaN(start) && start > gathered.horizon) continue;
        if (entry.discovery.missingSince) {
          entries.delete(entry.discovery.key);
          removed.push({ entry, reason: `the source hasn't shown it since ${entry.discovery.missingSince}` });
        } else {
          entry.discovery.missingSince = today;
          flaggedMissing.push(entry);
        }
      }
    }

    runs.push({ source: { id: source.id, name: source.name, url: source.url, mode: source.mode }, outcome: gathered.outcome, judged });
    recordHealth(state, source.id, gathered.outcome, today);
  }

  // Ended events drop out of the collected file (they're already hidden on the site).
  for (const entry of [...entries.values()]) {
    if (entry.listing.kind === "event" && eventEnd(entry.listing) <= now) {
      entries.delete(entry.discovery.key);
      removed.push({ entry, reason: "it has ended" });
    }
  }
  // Something removed above isn't also "missing, check by hand".
  const stillListed = new Set(entries.keys());
  const missing = flaggedMissing.filter((e) => stillListed.has(e.discovery.key));
  flaggedMissing.length = 0;
  flaggedMissing.push(...missing);

  const watches: WatchRun[] = [];
  for (const watch of input.watches) {
    const run = await runWatch(watch, getter);
    watches.push(run);
    recordHealth(state, watch.id, run.outcome, today);
  }
  // Health for sources that no longer exist is dropped.
  const live = new Set([...sources.map((s) => s.id), ...input.watches.map((w) => w.id)]);
  for (const id of Object.keys(state.sources)) if (!live.has(id)) delete state.sources[id];
  state.sources = Object.fromEntries(Object.entries(state.sources).sort(([a], [b]) => a.localeCompare(b)));

  const listings = [...entries.values()].sort(
    (a, b) =>
      (a.listing.kind === "event" ? a.listing.startsAt : "9").localeCompare(b.listing.kind === "event" ? b.listing.startsAt : "9") ||
      a.listing.id.localeCompare(b.listing.id),
  );
  return { runs, watches, collected: { listings }, state, removed, flaggedMissing };
}

/** Health only changes on a transition, so a quiet week rewrites nothing. */
function recordHealth(state: DiscoveryState, id: string, outcome: SourceOutcome, today: string): void {
  const status =
    outcome.status === "ok"
      ? "ok"
      : outcome.status === "failed"
        ? outcome.kind === "robots-disallowed" || outcome.kind === "blocked"
          ? "blocked"
          : "failing"
        : outcome.status;
  const detail = outcome.status === "failed" ? outcome.message : outcome.status === "ok" ? undefined : outcome.reason;
  const previous = state.sources[id];
  if (previous?.status === status) return;
  state.sources[id] = { status, since: today, ...(detail ? { detail } : {}) };
}

async function runWatch(watch: RoleWatch, getter: PageGetter): Promise<WatchRun> {
  const about = { id: watch.id, name: watch.name, url: watch.url, organizer: watch.organizer };
  const page = await getter.get(watch.url);
  if (!page.ok) return { watch: about, outcome: { status: "failed", kind: page.kind, message: page.message }, unknown: [] };
  const text =
    watch.scope === "headings"
      ? [...page.text.matchAll(/<h[2-4]\b[^>]*>([\s\S]*?)<\/h[2-4]>/gi)].map((m) => htmlToLines(m[1]).join(" ")).join("\n")
      : htmlToLines(page.text).join("\n");
  const names = [...new Set([...text.matchAll(new RegExp(watch.pattern.source, watch.pattern.flags))].map((m) => (m[1] ?? "").trim()).filter(Boolean))];
  const key = (name: string) => name.toLowerCase().replace(/\s+/g, " ");
  const known = new Set(watch.known.map(key));
  // None of the names we know are on the page any more: it was rewritten, so "nothing new" means nothing.
  if (!names.some((n) => known.has(key(n)))) {
    return { watch: about, outcome: { status: "changed", reason: "none of the program names it's known for are on the page any more" }, unknown: [] };
  }
  return { watch: about, outcome: { status: "ok", pages: 1, found: names.length }, unknown: names.filter((n) => !known.has(key(n))) };
}
