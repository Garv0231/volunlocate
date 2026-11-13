import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseFavorites, toggleFavorite } from "@/lib/favorites";
import { hiddenSummary, savedView } from "@/lib/saved";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// The Saved page: which saved listings are shown, in what order, and how hidden
// ones are explained. Synthetic listings, so these don't depend on the catalog.

const NOW = new Date("2026-10-20T12:00:00Z");

const CATALOG = [
  makeEvent({ id: "later", title: "Later Cleanup", startsAt: "2026-11-07T13:00:00.000Z", endsAt: "2026-11-07T15:00:00.000Z" }),
  makeEvent({ id: "soon", title: "Soon Cleanup" }), // Oct 24
  makeEvent({ id: "ended", startsAt: "2026-10-10T13:00:00.000Z", endsAt: "2026-10-10T15:00:00.000Z" }),
  // Started already but hasn't ended, so it's still shown.
  makeEvent({ id: "running", title: "All-Day Drive", startsAt: "2026-10-20T10:00:00.000Z", endsAt: "2026-10-20T20:00:00.000Z" }),
  makeEvent({ id: "cancelled", title: "Cancelled Cleanup", isCancelled: true }),
  makeOngoing({ id: "pantry", title: "Pantry Shelf Stocker" }),
  makeOngoing({ id: "garden", title: "Garden Helper" }),
  makeOngoing({ id: "stale", lastVerifiedAt: "2026-06-01" }),
];

const ids = (list: { id: string }[]) => list.map((o) => o.id);

describe("saved view", () => {
  test("shows current dated events soonest first, then ongoing roles by title", () => {
    const view = savedView(["pantry", "later", "garden", "soon", "running"], CATALOG, NOW);
    assert.deepEqual(ids(view.events), ["running", "soon", "later"]);
    assert.deepEqual(ids(view.ongoing), ["garden", "pantry"]);
    assert.deepEqual(view.hiddenIds, []);
    assert.equal(hiddenSummary(view), null);
  });

  test("the order doesn't depend on the order things were saved", () => {
    const a = savedView(["soon", "later", "pantry"], CATALOG, NOW);
    const b = savedView(["pantry", "later", "soon"], CATALOG, NOW);
    assert.deepEqual([ids(a.events), ids(a.ongoing)], [ids(b.events), ids(b.ongoing)]);
  });

  test("cancelled listings stay visible (the card says they're cancelled), as on the homepage", () => {
    assert.deepEqual(ids(savedView(["cancelled"], CATALOG, NOW).events), ["cancelled"]);
  });

  test("ended events, stale roles and removed listings are hidden, and can all be cleared", () => {
    const view = savedView(["soon", "ended", "stale", "gone-forever"], CATALOG, NOW);
    assert.deepEqual(ids(view.events), ["soon"]);
    assert.deepEqual(ids(view.ended), ["ended", "stale"]);
    assert.deepEqual(view.missing, ["gone-forever"]);
    assert.deepEqual(view.hiddenIds.sort(), ["ended", "gone-forever", "stale"]);
  });

  test("an event is hidden the moment it ends", () => {
    const event = makeEvent({ id: "x" });
    assert.equal(savedView(["x"], [event], new Date("2026-10-24T14:59:59Z")).events.length, 1);
    assert.equal(savedView(["x"], [event], new Date("2026-10-24T15:00:00Z")).ended.length, 1);
  });

  test("duplicate IDs are counted once", () => {
    const view = savedView(["soon", "soon", "gone", "gone"], CATALOG, NOW);
    assert.equal(view.events.length, 1);
    assert.deepEqual(view.hiddenIds, ["gone"]);
  });

  test("clearing the hidden IDs with the existing toggle leaves exactly the shown ones", () => {
    let saved = ["soon", "ended", "pantry", "gone"];
    const view = savedView(saved, CATALOG, NOW);
    for (const id of view.hiddenIds) saved = toggleFavorite(saved, id);
    assert.deepEqual(saved.sort(), ["pantry", "soon"]);
    // And the stored form round-trips unchanged.
    assert.deepEqual(parseFavorites(JSON.stringify(saved)), saved);
  });
});

describe("hidden summary", () => {
  const summary = (saved: string[]) => hiddenSummary(savedView(saved, CATALOG, NOW));

  test("ended events are described as ended", () => {
    assert.equal(summary(["ended"]), "1 saved event has ended.");
    const two = [...CATALOG, makeEvent({ id: "ended2", startsAt: "2026-10-01T13:00:00.000Z", endsAt: "2026-10-01T15:00:00.000Z" })];
    assert.equal(hiddenSummary(savedView(["ended", "ended2"], two, NOW)), "2 saved events have ended.");
  });

  test("removed listings and stale roles are described as no longer listed", () => {
    assert.equal(summary(["gone"]), "1 saved opportunity is no longer listed.");
    assert.equal(summary(["gone", "stale"]), "2 saved opportunities are no longer listed.");
  });

  test("both kinds together", () => {
    assert.equal(summary(["soon", "ended", "gone"]), "1 saved event has ended. 1 other opportunity is no longer listed.");
  });

  test("every hidden ID is accounted for in the sentence", () => {
    for (const saved of [["ended"], ["gone", "stale"], ["ended", "stale", "gone", "soon"]]) {
      const view = savedView(saved, CATALOG, NOW);
      const counted = [...(hiddenSummary(view) ?? "").matchAll(/(\d+) (?:saved|other)/g)].reduce((n, m) => n + Number(m[1]), 0);
      assert.equal(counted, view.hiddenIds.length, saved.join(","));
    }
  });
});
