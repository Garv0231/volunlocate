import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { site } from "@/config/site";
import { REGION_CENTER } from "@/data/discovery-sources";
import { applyFilters, DEFAULT_FILTERS, isOutsideHomeArea } from "@/lib/filters";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// Without a ZIP code, listings near Alpharetta come first; nothing is hidden, and
// with a ZIP code the order is unchanged.

const NOW = new Date("2026-10-20T12:00:00Z");
const intown = makeEvent({ id: "intown", lat: 33.7359, lng: -84.3709, startsAt: "2026-10-24T13:00:00.000Z", endsAt: "2026-10-24T15:00:00.000Z" });
const roswell = makeEvent({ id: "roswell", lat: 34.0527, lng: -84.3916, startsAt: "2026-11-07T13:00:00.000Z", endsAt: "2026-11-07T15:00:00.000Z" });
const multi = makeOngoing({ id: "multi", lat: null, lng: null, locationPrecision: "multiple", lastVerifiedAt: "2026-10-15" });
const ids = (rs: { event: { id: string } }[]) => rs.map((r) => r.event.id);

describe("home area first", () => {
  test("the home area is Alpharetta, the same center discovery uses", () => {
    assert.deepEqual(site.homeArea.center, REGION_CENTER);
    assert.equal(isOutsideHomeArea(intown), true, "Grant Park is about 24 mi away");
    assert.equal(isOutsideHomeArea(roswell), false);
    assert.equal(isOutsideHomeArea(multi), false, "no single map point: kept with the nearby group");
    const unannounced = makeEvent({ id: "tba", lat: null, lng: null, locationPrecision: "undisclosed", locationNote: "Shared after sign-up" });
    assert.equal(isOutsideHomeArea(unannounced), true, "not known to be nearby, as with the radius filter");
  });

  test("without a ZIP code, nearby listings come first, each group still soonest first; nothing is hidden", () => {
    const r = applyFilters([intown, roswell, multi], { ...DEFAULT_FILTERS, radius: null }, null, NOW);
    assert.deepEqual(ids(r), ["roswell", "multi", "intown"]);
  });

  test("with a ZIP code, the order is unchanged: soonest first, or nearest", () => {
    const origin = { lat: 33.75, lng: -84.39 };
    assert.deepEqual(ids(applyFilters([roswell, intown], { ...DEFAULT_FILTERS, radius: null }, origin, NOW)).slice(0, 2), ["intown", "roswell"]);
  });
});
