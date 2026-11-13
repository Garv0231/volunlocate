import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOG } from "@/data/catalog";
import { eventDetailModel, safeExternalUrl } from "@/lib/event-detail";
import { getEventById, getEventInfo } from "@/lib/events";
import type { AvailabilityStatus, Opportunity } from "@/lib/types";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// The event detail page's rules: when sign-up is offered, how the action reads
// for each availability status, and which notices appear. Synthetic listings, so
// these don't depend on the live catalog.

const NOW = new Date("2026-10-20T12:00:00Z");
const ROSWELL = { lat: 34.0527, lng: -84.3916 };
const DOWNTOWN = { lat: 33.749, lng: -84.388 };

const withStatus = (status: AvailabilityStatus, o: Opportunity = makeEvent()): Opportunity => ({
  ...o,
  availability: { status, checkedAt: status === "unverified" ? null : "2026-10-19", detail: "What the page showed." },
});
const model = (o: Opportunity, origin: typeof ROSWELL | null = null, zip: string | null = null) =>
  eventDetailModel(o, NOW, origin, zip);

describe("event detail: sign-up action by availability", () => {
  test("open and waitlist use the organizer's own action, as the primary button", () => {
    for (const status of ["open", "waitlist"] as const) {
      const m = model(withStatus(status));
      assert.equal(m.showSignup, true, status);
      assert.equal(m.action.primary, true, status);
      assert.equal(m.action.label, "Register", status);
      assert.equal(m.availability.status, status);
    }
    assert.deepEqual(model(withStatus("open")).notices, [], "open needs no notice");
    assert.match(model(withStatus("waitlist")).notices[0].text, /waitlist/);
  });

  test("full and no openings are linked neutrally, with a warning", () => {
    const full = model(withStatus("full"));
    assert.equal(full.action.primary, false);
    assert.equal(full.action.label, "Check Trees Atlanta for openings");
    assert.deepEqual(full.notices.map((n) => n.tone), ["warn"]);
    assert.match(full.notices[0].text, /full/);
    const none = model(withStatus("none-listed"));
    assert.equal(none.action.label, "Check Trees Atlanta for new openings");
    assert.equal(none.notices[0].tone, "warn");
  });

  test("not yet open and unconfirmed never promise a spot", () => {
    const later = model(withStatus("not-yet-open"));
    assert.equal(later.action.primary, false);
    assert.equal(later.action.label, "View details on Trees Atlanta");
    assert.equal(later.notices[0].text, "Sign-up isn't open yet.");
    const unknown = model(withStatus("unverified"));
    assert.equal(unknown.action.label, "See what's open on Trees Atlanta");
    assert.deepEqual(unknown.notices, []);
  });

  test("an outdated or unconfirmed check is shown as unconfirmed, not as its old status", () => {
    const stale = model({ ...withStatus("open"), availability: { status: "open", checkedAt: "2026-10-01", detail: "x" } });
    assert.equal(stale.availability.status, "unverified");
    assert.equal(stale.action.primary, false);
    const unconfirmed = model({
      ...withStatus("open"),
      availability: { status: "open", checkedAt: "2026-10-19", detail: "x", unconfirmedAt: "2026-10-20T10:00:00Z", unconfirmedReason: "the page changed." },
    });
    assert.equal(unconfirmed.availability.status, "unverified");
    assert.equal(unconfirmed.action.primary, false);
  });
});

describe("event detail: when sign-up isn't offered", () => {
  test("a cancelled listing offers no sign-up and says why", () => {
    // "full" has its own notice; on a cancelled listing it would only add noise.
    const m = model({ ...withStatus("full"), isCancelled: true });
    assert.equal(m.showSignup, false);
    assert.deepEqual(m.notices.map((n) => n.tone), ["warn"]);
    assert.match(m.notices[0].text, /cancelled/);
  });

  test("an event that already happened offers no sign-up", () => {
    const m = model(withStatus("open", makeEvent({ startsAt: "2026-10-10T13:00:00.000Z", endsAt: "2026-10-10T15:00:00.000Z" })));
    assert.equal(m.current, false);
    assert.equal(m.showSignup, false);
    assert.equal(m.notices[0].text, "This event has already happened.");
  });

  test("a role not re-verified for 90 days keeps its link, with a warning", () => {
    const m = model(withStatus("open", makeOngoing({ lastVerifiedAt: "2026-06-01" })));
    assert.equal(m.current, false);
    assert.equal(m.showSignup, true);
    assert.match(m.notices[0].text, /haven't been confirmed in a while/);
  });

  test("a missing or unusable sign-up link is never linked, and the page says so", () => {
    for (const url of ["", "not a url", "http://example.org/signup", "javascript:alert(1)"]) {
      const o = withStatus("open");
      const m = model({ ...o, signup: { ...o.signup, url } });
      assert.equal(m.signupHref, null, url);
      assert.equal(m.showSignup, false, url);
      assert.match(m.notices.at(-1)!.text, /don't have a working sign-up link/, url);
    }
  });

  test("valid https links are used exactly as listed", () => {
    for (const url of ["https://nfcc.volunteerhub.com/vv2/lp/StudentVolunteering/", "https://example.org/a?b=c#d", "https://example.org"]) {
      assert.equal(safeExternalUrl(url), url);
    }
    for (const o of CATALOG) assert.equal(model(o).signupHref, o.signup.url, `${o.id}: every catalog link is usable`);
  });
});

describe("event detail: distance and event IDs", () => {
  test("distance is shown from the student's ZIP, except for multi-site programs", () => {
    assert.equal(model(makeEvent(), ROSWELL, "30075").distanceLabel, "Under 1 mi from 30075");
    assert.match(model(makeEvent(), DOWNTOWN, "30303").distanceLabel ?? "", /^About \d+ mi from 30303$/);
    assert.equal(model(makeEvent({ locationPrecision: "multiple" }), DOWNTOWN, "30303").distanceLabel, null);
    assert.equal(model(makeEvent()).distanceLabel, null, "no ZIP, no distance");
  });

  test("every catalog ID resolves, and unknown IDs resolve to nothing (the route shows 404)", () => {
    for (const o of CATALOG) {
      assert.equal(getEventById(o.id)?.id, o.id); // with source-status applied, so not the same object
      assert.ok(getEventInfo(o.id));
    }
    for (const id of ["does-not-exist", "", "../saved", "TREES-ATLANTA"]) {
      assert.equal(getEventById(id), null, id);
      assert.equal(getEventInfo(id), null, id);
    }
  });
});
