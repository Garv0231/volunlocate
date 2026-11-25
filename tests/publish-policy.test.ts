import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  CAPS,
  classifyCatalogCheck,
  classifyDiscovery,
  type PolicyVerdict,
  policyReport,
  runTier,
  wouldPublish,
} from "@/lib/automation/publish-policy";
import type { CollectedEntry, CollectedFile } from "@/lib/discovery/types";
import type { SourceStatusFile } from "@/lib/source-status";
import type { DatedOpportunity } from "@/lib/types";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// The publishing policy decides which bot changes could go live without a person.
// It runs in shadow mode only. Every test here is about keeping uncertain or
// consequential changes in front of a person.

const NOW = new Date("2026-11-25T15:00:00Z");
const SOURCE = "trees-atlanta-calendar";

const collectedEvent = (id: string, overrides: Partial<DatedOpportunity> = {}, sourceId = SOURCE): CollectedEntry => ({
  listing: makeEvent({
    id,
    collectionMethod: "collected",
    locationPrecision: "place",
    availability: { status: "unverified", checkedAt: null, detail: "Not confirmed." },
    startsAt: "2026-12-05T14:00:00.000Z",
    endsAt: "2026-12-05T17:00:00.000Z",
    ...overrides,
  }),
  discovery: { sourceId, key: `${sourceId}:${id}`, firstSeen: "2026-11-20" },
});
const file = (...entries: CollectedEntry[]): CollectedFile => ({ listings: entries });
const discovery = (before: CollectedFile, after: CollectedFile, extra: Partial<Parameters<typeof classifyDiscovery>[0]> = {}) =>
  classifyDiscovery({ before, after, stateBefore: null, stateAfter: null, now: NOW, sourcesNeedingAttention: 0, ...extra });
const tiers = (v: PolicyVerdict) => Object.fromEntries(v.changes.map((c) => [c.id, c.tier]));

const EXISTING = collectedEvent("existing");

describe("publishing policy: discovery changes", () => {
  test("a validated listing at a verified place from an established source is 'validated', never 'routine'", () => {
    const v = discovery(file(EXISTING), file(EXISTING, collectedEvent("new")));
    assert.deepEqual(tiers(v), { new: "validated" });
    assert.equal(wouldPublish(v, "routine"), false);
    assert.equal(wouldPublish(v, "validated"), true);
  });

  test("new listings that need a person: a new source, an approximate or unannounced place, an availability claim, an unconfirmed time, a cancellation", () => {
    const cases: [CollectedEntry, RegExp][] = [
      [collectedEvent("first", {}, "new-source"), /first listing from new-source/],
      [collectedEvent("area", { locationPrecision: "area" }), /approximate/],
      [collectedEvent("hidden", { locationPrecision: "undisclosed" }), /undisclosed/],
      [collectedEvent("full", { availability: { status: "full", checkedAt: "2026-11-24", detail: "Full." } }), /claims availability/],
      [collectedEvent("time", { timeConfirmed: false }), /time isn't confirmed/],
      [collectedEvent("off", { isCancelled: true }), /cancelled/],
    ];
    for (const [entry, why] of cases) {
      const v = discovery(file(EXISTING), file(EXISTING, entry));
      assert.equal(v.changes[0].tier, "review", entry.listing.id);
      assert.match(v.changes[0].why, why);
      assert.equal(wouldPublish(v, "validated"), false);
    }
  });

  test("an ended event leaving is routine; any other removal needs a person", () => {
    const ended = collectedEvent("ended", { startsAt: "2026-11-21T14:00:00.000Z", endsAt: "2026-11-21T17:00:00.000Z" });
    const upcoming = collectedEvent("upcoming");
    const v = discovery(file(EXISTING, ended, upcoming), file(EXISTING));
    assert.deepEqual(tiers(v), { ended: "routine", upcoming: "review" });
    assert.match(v.changes.find((c) => c.id === "upcoming")!.why, /hasn't ended/);
    assert.equal(wouldPublish(discovery(file(EXISTING, ended), file(EXISTING)), "routine"), true);
  });

  test("date, place, age, sign-up and cancellation changes always need a person", () => {
    const changes: Partial<DatedOpportunity>[] = [
      { startsAt: "2026-12-04T14:00:00.000Z" },
      { lat: 33.9 },
      { venueName: "Somewhere else" },
      { minAge: 12 },
      { ageNote: "Ages 14+" },
      { signup: { url: "https://example.org/other", label: "Register", site: "Example", note: null } },
      { isCancelled: true },
      { availability: { status: "full", checkedAt: "2026-11-24", detail: "Full." } },
    ];
    for (const change of changes) {
      const v = discovery(file(EXISTING), file(collectedEvent("existing", change)));
      assert.equal(v.changes[0].tier, "review", JSON.stringify(change));
    }
  });

  test("wording is 'validated', confirmation dates and bookkeeping are 'routine'", () => {
    assert.equal(discovery(file(EXISTING), file(collectedEvent("existing", { summary: "New words" }))).changes[0].tier, "validated");
    assert.equal(discovery(file(EXISTING), file(collectedEvent("existing", { lastVerifiedAt: "2026-11-25" }))).changes[0].tier, "routine");
    const reworded = { status: "unverified" as const, checkedAt: null, detail: "Different words." };
    assert.equal(discovery(file(EXISTING), file(collectedEvent("existing", { availability: reworded }))).changes[0].tier, "validated");
    const rechecked = { ...EXISTING.listing.availability, checkedAt: "2026-11-25" };
    assert.equal(discovery(file(EXISTING), file(collectedEvent("existing", { availability: rechecked }))).changes[0].tier, "routine");
    const flagged = { ...EXISTING, discovery: { ...EXISTING.discovery, missingSince: "2026-11-25" } };
    assert.equal(discovery(file(EXISTING), file(flagged)).changes[0].tier, "routine", "missingSince isn't shown on the site");
    const state = discovery(file(EXISTING), file(EXISTING), {
      stateBefore: { sources: {} },
      stateAfter: { sources: { x: { status: "ok", since: "2026-11-25" } } },
    });
    assert.deepEqual(state.changes.map((c) => [c.id, c.tier]), [["src/data/discovery-state.json", "routine"]]);
  });

  test("a field the policy doesn't know about needs a person", () => {
    const odd = { ...EXISTING, listing: { ...EXISTING.listing, surprise: true } } as unknown as CollectedEntry;
    const v = discovery(file(EXISTING), file(odd));
    assert.equal(v.changes[0].tier, "review");
    assert.match(v.changes[0].why, /doesn't classify/);
  });

  test("a source that wasn't read completely, a missing summary, or too many changes hold the whole run", () => {
    const ended = (i: number) => collectedEvent(`ended-${i}`, { startsAt: "2026-11-21T14:00:00.000Z", endsAt: "2026-11-21T17:00:00.000Z" });
    const routineOnly = [file(EXISTING, ended(0)), file(EXISTING)] as const;
    assert.equal(wouldPublish(discovery(...routineOnly), "routine"), true);
    for (const extra of [{ sourcesNeedingAttention: 1 }, { sourcesNeedingAttention: null }]) {
      const v = discovery(...routineOnly, extra);
      assert.equal(runTier(v), "review");
      assert.equal(wouldPublish(v, "routine"), false);
    }
    const many = Array.from({ length: CAPS.endedRemovals + 1 }, (_, i) => ended(i));
    const bulk = discovery(file(EXISTING, ...many), file(EXISTING));
    assert.ok(bulk.changes.every((c) => c.tier === "routine"));
    assert.match(bulk.blockers.join(), /ended events removed at once/);
    assert.equal(wouldPublish(bulk, "routine"), false);
    const adds = Array.from({ length: CAPS.additions + 1 }, (_, i) => collectedEvent(`add-${i}`));
    assert.match(discovery(file(EXISTING), file(EXISTING, ...adds)).blockers.join(), /new listings at once/);
  });

  test("no changes: nothing to publish, and the report says so", () => {
    const v = discovery(file(EXISTING), file(EXISTING), { sourcesNeedingAttention: null });
    assert.equal(runTier(v), null);
    assert.equal(wouldPublish(v, "routine"), false);
    assert.match(policyReport(v), /No changes to publish/);
  });
});

describe("publishing policy: catalog check changes", () => {
  const listing = makeOngoing({ id: "pantry", availability: { status: "open", checkedAt: "2026-11-01", detail: "Shifts are open." } });
  const status = (entry: SourceStatusFile["listings"][string] | null): SourceStatusFile => ({ listings: entry ? { pantry: entry } : {} });
  const check = (before: SourceStatusFile, after: SourceStatusFile, failedChecks: number | null = 0) =>
    classifyCatalogCheck({ before, after, catalog: [listing], failedChecks });

  test("re-confirming the same facts or the same status only moves dates: routine", () => {
    assert.equal(check(status(null), status({ detailsVerifiedAt: "2026-11-25T10:00:00Z" })).changes[0].tier, "routine");
    const v = check(
      status({ availability: { status: "open", confirmedAt: "2026-11-20T10:00:00Z" } }),
      status({ availability: { status: "open", confirmedAt: "2026-11-25T10:00:00Z" } }),
    );
    assert.equal(v.changes[0].tier, "routine");
    assert.equal(wouldPublish(v, "routine"), true);
    assert.equal(check(status(null), status({ availability: { status: "open", confirmedAt: "2026-11-25T10:00:00Z" } })).changes[0].tier, "routine");
  });

  test("a different status, or anything a sign-up calendar newly shows, needs a person", () => {
    assert.equal(check(status(null), status({ availability: { status: "full", confirmedAt: "2026-11-25T10:00:00Z" } })).changes[0].tier, "review");
    const observed = (s: "open" | "full", detail: string) => status({ availability: { status: s, confirmedAt: "2026-11-25T10:00:00Z", detail } });
    assert.equal(check(observed("open", "3 shifts open"), observed("full", "All shifts full")).changes[0].tier, "review");
    assert.equal(check(observed("open", "3 shifts open"), observed("open", "1 shift open")).changes[0].tier, "review");
    assert.equal(check(status(null), observed("open", "3 shifts open")).changes[0].tier, "review");
  });

  test("withdrawing a claim ('Openings not confirmed') is validated; lifting it needs a person", () => {
    const confirmed = status({ availability: { status: "open", confirmedAt: "2026-11-20T10:00:00Z" } });
    const unconfirmed = status({
      availability: { status: "open", confirmedAt: "2026-11-20T10:00:00Z" },
      unconfirmed: { status: "open", since: "2026-11-25T10:00:00Z", reason: "The page no longer says shifts are open." },
    });
    assert.equal(check(confirmed, unconfirmed).changes[0].tier, "validated");
    assert.equal(check(unconfirmed, confirmed).changes[0].tier, "review");
  });

  test("dropped confirmations need a person; entries for listings no longer in the catalog are routine", () => {
    assert.equal(check(status({ detailsVerifiedAt: "2026-11-20T10:00:00Z" }), status(null)).changes[0].tier, "review");
    const gone = classifyCatalogCheck({ before: { listings: { old: { detailsVerifiedAt: "x" } } }, after: { listings: {} }, catalog: [listing], failedChecks: 0 });
    assert.equal(gone.changes[0].tier, "routine");
  });

  test("a failed page check, a missing summary or too many changes hold the run", () => {
    const after = status({ detailsVerifiedAt: "2026-11-25T10:00:00Z" });
    assert.equal(wouldPublish(check(status(null), after, 1), "routine"), false);
    assert.equal(wouldPublish(check(status(null), after, null), "routine"), false);
    const many = Object.fromEntries(Array.from({ length: CAPS.reconfirmations + 1 }, (_, i) => [`l${i}`, { detailsVerifiedAt: "2026-11-25T10:00:00Z" }]));
    const bulk = classifyCatalogCheck({ before: { listings: {} }, after: { listings: many }, catalog: [], failedChecks: 0 });
    assert.match(bulk.blockers.join(), /listings changed at once/);
  });
});

describe("publishing policy: shadow mode", () => {
  test("the report says publishing is off and nothing was published, and lists each change", () => {
    const v = discovery(file(EXISTING), file(EXISTING, collectedEvent("new", { title: "A | B @someone" })), { sourcesNeedingAttention: 1 });
    const report = policyReport(v);
    assert.match(report, /Automatic publishing is \*\*off\*\*/);
    assert.match(report, /nothing was published/);
    assert.match(report, /With \*\*validated\*\* changes enabled: would wait for a person/);
    assert.match(report, /Held for a person, whatever the changes/);
    assert.match(report, /doesn't mean anyone confirmed the listing describes the right event/, "validation is never presented as content review");
    assert.match(report, /\| validated \| `new` \| new listing "A \/ B @​someone" \|/, "table-safe and mention-safe");
  });

  test("both bot workflows run the policy in shadow mode only, without new permissions", () => {
    for (const [name, kind] of [["discovery.yml", "discovery"], ["catalog-check.yml", "catalog"]]) {
      const yml = readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), "utf8");
      const step = /- name: Assess the publishing policy \(shadow mode\)\n([\s\S]*?)\n\n/.exec(yml)?.[1] ?? "";
      assert.match(step, /continue-on-error: true/, `${name}: the shadow step can never block the pull request`);
      assert.match(step, new RegExp(`publish-policy\\.mts --kind ${kind} --base HEAD`), name);
      assert.ok(yml.indexOf("Assess the publishing policy") < yml.indexOf("Push the results branch"), `${name}: assessed before anything is pushed`);
      assert.match(yml, /cat "\$RUNNER_TEMP\/policy\.md"; fi\n\s+\} > "\$RUNNER_TEMP\/pr-body\.md"/, `${name}: the PR body carries the policy report`);
      // Shadow mode: nothing merges or publishes on the policy's say-so.
      assert.doesNotMatch(yml, /pulls\/[^\s]*\/merge|gh pr merge|AUTO_PUBLISH/, name);
    }
  });
});
