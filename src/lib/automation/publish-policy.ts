import type { CollectedEntry, CollectedFile, DiscoveryState } from "@/lib/discovery/types";
import { eventEnd } from "@/lib/opportunities";
import type { SourceStatusEntry, SourceStatusFile } from "@/lib/source-status";
import type { Opportunity } from "@/lib/types";

// The publishing policy: which of a bot run's changes could go live without a person
// merging them. It judges the exact data being written (the files before and after),
// not the pipeline's own account of it, so a bug elsewhere can't talk it into
// anything. It runs in shadow mode: it reports what it would do and publishes nothing.
//
// Tiers, from safest:
// - routine: nothing a visitor sees changes, except a "last confirmed" date or an
//   ended event leaving (it's already hidden by date). Bookkeeping files count here.
// - validated: a visible change from an established source that passed every
//   automated validation rule and claims nothing new (a new listing, a reworded summary, a
//   status downgraded to "not confirmed").
// - review: anything that changes when or where something happens, who may come,
//   where to sign up, or whether there are openings; a cancellation; any removal of
//   a listing that hasn't ended; a new source's first listing; and anything the
//   policy doesn't recognize.
// "Validated" is about form, never content: dates, places, links and ages passed
// the rules, but nobody has checked that the listing describes the right event
// (the Nov 23 run passed a TikTok-video session off as a litter cleanup). Only a
// person's review establishes that a listing's content is accurate.
// Run-level blockers (a source that failed or wasn't read completely, a change bigger
// than the caps) send the whole run to review, whatever its changes are.

export type Tier = "routine" | "validated" | "review";
export const TIERS: readonly Tier[] = ["routine", "validated", "review"];

export interface PolicyChange {
  /** The data file the change is in. */
  file: string;
  /** The listing ID, or the file for file-level changes. */
  id: string;
  tier: Tier;
  /** What changed, in a few words. */
  what: string;
  /** Why it's in this tier. */
  why: string;
}

export interface PolicyVerdict {
  changes: PolicyChange[];
  /** Reasons the whole run needs a person, whatever its changes are. */
  blockers: string[];
}

/** Limits per run: a change bigger than these is held for a person even if each part looks routine. */
export const CAPS = {
  /** New listings in one discovery run. */
  additions: 8,
  /** Ended events dropped in one run. */
  endedRemovals: 15,
  /** Listings whose confirmation dates move in one catalog check. */
  reconfirmations: 60,
} as const;

/** The most cautious tier among a run's changes ("review" when anything blocks it), or null when there are none. */
export function runTier(verdict: PolicyVerdict): Tier | null {
  if (!verdict.changes.length) return null;
  if (verdict.blockers.length) return "review";
  let worst = -1;
  for (const c of verdict.changes) worst = Math.max(worst, TIERS.indexOf(c.tier));
  return worst < 0 ? null : TIERS[worst];
}

/**
 * Whether the run could be published with automatic publishing enabled up to `level`:
 * only when nothing blocks it and every change is at that tier or safer. "review" is
 * never automatic.
 */
export function wouldPublish(verdict: PolicyVerdict, level: Exclude<Tier, "review">): boolean {
  const tier = runTier(verdict);
  return tier !== null && tier !== "review" && TIERS.indexOf(tier) <= TIERS.indexOf(level);
}

// ---------------------------------------------------------------------------
// Discovery: src/data/collected.json and discovery-state.json

const COLLECTED_FILE = "src/data/collected.json";
const STATE_FILE = "src/data/discovery-state.json";

/** Listing fields whose change always needs a person: when, where, who, how to join, and status. */
const REVIEW_FIELDS = new Set([
  "kind",
  "startsAt",
  "endsAt",
  "timeConfirmed",
  "timeZone",
  "venueName",
  "address",
  "city",
  "zip",
  "lat",
  "lng",
  "locationPrecision",
  "locationSource",
  "locationNote",
  "minAge",
  "maxAge",
  "recommendedMinAge",
  "guardianRequiredUnder",
  "ageNote",
  "signup",
  "sourceUrl",
  "isCancelled",
  "organizer",
  "collectionMethod",
]);
/** Wording and presentation: visible, but they don't change what a student would do. */
const WORDING_FIELDS = new Set(["title", "summary", "description", "image", "tags", "category"]);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function changedFields(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !same(before[k], after[k])).sort();
}

const hasEnded = (o: Opportunity, now: Date) => o.kind === "event" && eventEnd(o) <= now;

function classifyAddition(entry: CollectedEntry, established: boolean): Pick<PolicyChange, "tier" | "why"> {
  const o = entry.listing;
  if (!established) return { tier: "review", why: `the first listing from ${entry.discovery.sourceId}, which has no listings yet` };
  if (o.isCancelled) return { tier: "review", why: "it's marked cancelled" };
  if (o.locationPrecision !== "address" && o.locationPrecision !== "place") {
    return { tier: "review", why: `its location is ${o.locationPrecision === "area" ? "approximate" : o.locationPrecision}` };
  }
  if (o.availability.status !== "unverified") return { tier: "review", why: `it claims availability ("${o.availability.status}")` };
  if (o.kind === "event" && !o.timeConfirmed) return { tier: "review", why: "its time isn't confirmed" };
  return { tier: "validated", why: "it passed validation, at a verified place, from a source that already has listings; its content isn't checked" };
}

function classifyUpdate(before: CollectedEntry, after: CollectedEntry): Pick<PolicyChange, "tier" | "what" | "why"> {
  const fields = changedFields(before.listing as unknown as Record<string, unknown>, after.listing as unknown as Record<string, unknown>);
  const meta = changedFields(before.discovery, after.discovery);
  const what = [...fields, ...meta.map((m) => `discovery.${m}`)].join(", ");
  const review = fields.filter((f) => REVIEW_FIELDS.has(f));
  if (review.length) return { tier: "review", what, why: `changes ${review.join(", ")}` };
  const availability = fields.includes("availability");
  if (availability && before.listing.availability.status !== after.listing.availability.status) {
    return { tier: "review", what, why: `availability changes from "${before.listing.availability.status}" to "${after.listing.availability.status}"` };
  }
  const unknown = fields.filter((f) => !WORDING_FIELDS.has(f) && f !== "availability" && f !== "lastVerifiedAt");
  if (unknown.length) return { tier: "review", what, why: `changes ${unknown.join(", ")}, which the policy doesn't classify` };
  const wording = fields.filter((f) => WORDING_FIELDS.has(f));
  // Same status: only its "checked" date may move without a person seeing new words.
  if (availability && before.listing.availability.detail !== after.listing.availability.detail) wording.push("availability wording");
  if (wording.length) return { tier: "validated", what, why: `wording only (${wording.join(", ")})` };
  return { tier: "routine", what, why: fields.length ? "only confirmation dates change" : "bookkeeping only; nothing on the site changes" };
}

/**
 * Classifies a discovery run's changes. `blockers` come from the run itself:
 * `sourcesNeedingAttention` is the run summary's count of sources that failed,
 * changed or weren't read completely.
 */
export function classifyDiscovery(input: {
  before: CollectedFile;
  after: CollectedFile;
  stateBefore: DiscoveryState | null;
  stateAfter: DiscoveryState | null;
  now: Date;
  sourcesNeedingAttention: number | null;
}): PolicyVerdict {
  const changes: PolicyChange[] = [];
  const blockers: string[] = [];
  const before = new Map(input.before.listings.map((e) => [e.listing.id, e]));
  const after = new Map(input.after.listings.map((e) => [e.listing.id, e]));
  const established = new Set(input.before.listings.map((e) => e.discovery.sourceId));

  let additions = 0;
  let ended = 0;
  for (const [id, entry] of after) {
    const old = before.get(id);
    if (!old) {
      additions++;
      changes.push({ file: COLLECTED_FILE, id, what: `new listing "${entry.listing.title}"`, ...classifyAddition(entry, established.has(entry.discovery.sourceId)) });
    } else if (!same(old, entry)) {
      changes.push({ file: COLLECTED_FILE, id, ...classifyUpdate(old, entry) });
    }
  }
  for (const [id, entry] of before) {
    if (after.has(id)) continue;
    if (hasEnded(entry.listing, input.now)) {
      ended++;
      changes.push({ file: COLLECTED_FILE, id, tier: "routine", what: "removed", why: "the event has ended (the site already hides it)" });
    } else {
      changes.push({ file: COLLECTED_FILE, id, tier: "review", what: "removed", why: "it hasn't ended: a removal for any other reason needs a person" });
    }
  }
  if (!same(input.stateBefore, input.stateAfter)) {
    changes.push({ file: STATE_FILE, id: STATE_FILE, tier: "routine", what: "source health", why: "bookkeeping only; nothing on the site changes" });
  }

  if (input.sourcesNeedingAttention === null) blockers.push("the run's summary is missing, so it's unknown whether every source was read");
  else if (input.sourcesNeedingAttention > 0) {
    blockers.push(`${input.sourcesNeedingAttention} source(s) failed, changed or weren't read completely`);
  }
  if (additions > CAPS.additions) blockers.push(`${additions} new listings at once (more than ${CAPS.additions})`);
  if (ended > CAPS.endedRemovals) blockers.push(`${ended} ended events removed at once (more than ${CAPS.endedRemovals})`);
  return { changes, blockers };
}

// ---------------------------------------------------------------------------
// Catalog check: src/data/source-status.json

const STATUS_FILE = "src/data/source-status.json";

function classifyStatusEntry(
  o: Opportunity | undefined,
  before: SourceStatusEntry | undefined,
  after: SourceStatusEntry | undefined,
): Pick<PolicyChange, "tier" | "what" | "why"> {
  const what = changedFields((before ?? {}) as Record<string, unknown>, (after ?? {}) as Record<string, unknown>).join(", ");
  if (!o) return { tier: "routine", what, why: "the listing is no longer in the catalog, so nothing on the site changes" };
  if (!after) return { tier: "review", what, why: "a listing's confirmations were dropped" };

  // A confirmation's status: what the check says the page shows.
  const statusBefore = before?.availability?.status ?? null;
  const statusAfter = after.availability?.status ?? null;
  if (!same(before?.availability ?? null, after.availability ?? null)) {
    if (statusAfter === null) return { tier: "review", what, why: "an availability confirmation was dropped" };
    if (after.availability?.detail || before?.availability?.detail) {
      // Observations from a sign-up calendar set open/full on the site.
      if (statusBefore !== statusAfter) return { tier: "review", what, why: `the sign-up calendar now shows "${statusAfter}" (was ${statusBefore ? `"${statusBefore}"` : "not observed"})` };
      if (before?.availability?.detail !== after.availability?.detail) return { tier: "review", what, why: "what the sign-up calendar shows changed" };
    } else if (statusBefore === null ? statusAfter !== o.availability.status : statusBefore !== statusAfter) {
      return { tier: "review", what, why: `availability is confirmed as "${statusAfter}", a different status from before` };
    }
  }
  if (!same(before?.unconfirmed ?? null, after.unconfirmed ?? null)) {
    if (!after.unconfirmed) return { tier: "review", what, why: `"Openings not confirmed" is lifted, so "${o.availability.status}" is shown again` };
    if (!before?.unconfirmed || before.unconfirmed.status !== after.unconfirmed.status) {
      return { tier: "validated", what, why: `"${after.unconfirmed.status}" is no longer confirmed, so the site shows "Openings not confirmed" (a claim withdrawn, none made)` };
    }
  }
  const known = new Set(["detailsVerifiedAt", "availability", "unconfirmed"]);
  const unknown = what.split(", ").filter((f) => f && !known.has(f));
  if (unknown.length) return { tier: "review", what, why: `changes ${unknown.join(", ")}, which the policy doesn't classify` };
  return { tier: "routine", what, why: "the page still shows the same facts and status; only confirmation dates change" };
}

/**
 * Classifies a catalog check's changes. `failedChecks` is the run's count of pages
 * it couldn't check (its warnings); `catalog` is every listing the site shows.
 */
export function classifyCatalogCheck(input: {
  before: SourceStatusFile;
  after: SourceStatusFile;
  catalog: readonly Opportunity[];
  failedChecks: number | null;
}): PolicyVerdict {
  const changes: PolicyChange[] = [];
  const blockers: string[] = [];
  const byId = new Map(input.catalog.map((o) => [o.id, o]));
  const ids = [...new Set([...Object.keys(input.before.listings), ...Object.keys(input.after.listings)])].sort();
  for (const id of ids) {
    const b = input.before.listings[id];
    const a = input.after.listings[id];
    if (same(b, a)) continue;
    changes.push({ file: STATUS_FILE, id, ...classifyStatusEntry(byId.get(id), b, a) });
  }
  if (input.failedChecks === null) blockers.push("the run's summary is missing, so it's unknown whether every page was checked");
  else if (input.failedChecks > 0) blockers.push(`${input.failedChecks} page check(s) failed or warned`);
  if (changes.length > CAPS.reconfirmations) blockers.push(`${changes.length} listings changed at once (more than ${CAPS.reconfirmations})`);
  return { changes, blockers };
}

// ---------------------------------------------------------------------------
// Reporting

const cell = (text: string) => text.replace(/\|/g, "/").replace(/[\r\n]+/g, " ").replace(/@/g, "@​");

/** The shadow-mode report: what automatic publishing would have done with this run, and why. */
export function policyReport(verdict: PolicyVerdict): string {
  const tier = runTier(verdict);
  const counts = TIERS.map((t) => `${verdict.changes.filter((c) => c.tier === t).length} ${t}`).join(", ");
  const lines = ["## Publishing policy (shadow mode)", ""];
  lines.push("Automatic publishing is **off**. This shows what the policy would do if it were on; nothing was published.", "");
  if (tier === null) {
    lines.push("No changes to publish.");
    return `${lines.join("\n")}\n`;
  }
  const say = (level: "routine" | "validated") =>
    `- With **${level}** changes enabled: ${wouldPublish(verdict, level) ? "**would publish** automatically" : "would wait for a person"}`;
  lines.push(say("routine"), say("validated"), "", `Changes: ${counts}.`, "");
  lines.push(
    "\"Validated\" means a change passed the automated checks (dates, places, links, ages). It doesn't mean anyone confirmed the listing describes the right event: that still takes a person comparing it with the organizer's page.",
    "",
  );
  if (verdict.blockers.length) {
    lines.push("**Held for a person, whatever the changes:**", ...verdict.blockers.map((b) => `- ${cell(b)}`), "");
  }
  lines.push("| Tier | Listing | What changed | Why |", "| --- | --- | --- | --- |");
  const ordered = [...verdict.changes].sort((a, b) => TIERS.indexOf(b.tier) - TIERS.indexOf(a.tier) || a.id.localeCompare(b.id));
  for (const c of ordered) lines.push(`| ${c.tier} | \`${cell(c.id)}\` | ${cell(c.what)} | ${cell(c.why)} |`);
  return `${lines.join("\n")}\n`;
}
