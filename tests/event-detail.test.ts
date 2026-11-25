import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOG } from "@/data/catalog";
import { directionsFor } from "@/lib/directions";
import { eventDetailModel, safeExternalUrl } from "@/lib/event-detail";
import { getEvents } from "@/lib/events";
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
  test("distance says it's straight-line from the ZIP code's center, except for multi-site programs", () => {
    assert.equal(model(makeEvent(), ROSWELL, "30075").distanceLabel, "Under 1 mi straight-line from ZIP 30075");
    assert.match(model(makeEvent(), DOWNTOWN, "30303").distanceLabel ?? "", /^About \d+ mi straight-line from ZIP 30303$/);
    assert.equal(
      model(makeEvent(), DOWNTOWN, "30303").distanceNote,
      "Measured in a straight line from the center of ZIP 30303, so the driving distance is usually longer.",
    );
    assert.equal(model(makeEvent({ locationPrecision: "multiple" }), DOWNTOWN, "30303").distanceLabel, null);
    assert.equal(model(makeEvent()).distanceLabel, null, "no ZIP, no distance");
    assert.equal(model(makeEvent()).distanceNote, null);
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

describe("event detail: sign-up is the organizer's own, and honest about openings", () => {
  test("every current catalog listing links to its own listed sign-up URL, never a shared one", () => {
    const now = new Date("2026-11-25T12:00:00Z");
    for (const o of getEvents()) {
      const m = eventDetailModel(o, now, null, null);
      if (!m.showSignup) continue;
      assert.equal(m.signupHref, o.signup.url, o.id);
      assert.ok(m.action.label.trim(), o.id);
      // Only a confirmed open (or waitlist) gets the solid "go" button.
      assert.equal(m.action.primary, m.availability.status === "open" || m.availability.status === "waitlist", o.id);
    }
  });

  test("not yet open is never presented as open, and says so", () => {
    const m = model(withStatus("not-yet-open"));
    assert.notEqual(m.availability.status, "open");
    assert.equal(m.action.primary, false);
    assert.ok(m.notices.some((n) => n.text === "Sign-up isn't open yet."));
  });

  test("a missing or unusable URL never produces a sign-up button", () => {
    for (const url of ["", "http://example.org", "javascript:alert(1)", "not a url"]) {
      const m = model({ ...makeEvent(), signup: { ...makeEvent().signup, url } });
      assert.equal(m.showSignup, false, url);
      assert.equal(m.signupHref, null, url);
    }
  });
});

describe("directions: only to a verified destination", () => {
  test("a published street address is used as the destination, for Google Maps and Apple Maps", () => {
    const o = makeEvent({ address: "5343 Roberts Dr, Dunwoody, GA 30338", locationPrecision: "address" });
    const d = directionsFor(o)!;
    assert.equal(d.destination, "5343 Roberts Dr, Dunwoody, GA 30338");
    assert.equal(d.google, "https://www.google.com/maps/dir/?api=1&destination=5343%20Roberts%20Dr%2C%20Dunwoody%2C%20GA%2030338");
    assert.equal(d.apple, "https://maps.apple.com/?daddr=5343%20Roberts%20Dr%2C%20Dunwoody%2C%20GA%2030338");
  });

  test("a named venue without an address uses its hand-checked coordinates", () => {
    const d = directionsFor(makeEvent({ address: null, venueName: "Grant Park", locationPrecision: "place", lat: 33.73586, lng: -84.37093 }))!;
    assert.equal(d.destination, "Grant Park");
    assert.equal(d.google, "https://www.google.com/maps/dir/?api=1&destination=33.73586%2C-84.37093");
    assert.equal(d.apple, "https://maps.apple.com/?daddr=33.73586%2C-84.37093");
  });

  test("an approximate map point (neighborhood, city or ZIP center) is never a destination", () => {
    // A neighborhood center, with no address: no directions.
    assert.equal(directionsFor(makeEvent({ address: null, venueName: null, locationPrecision: "area", locationSource: "the center of x" })), null);
    // A ZIP-center map point, but the organizer publishes the street address: route to the address, not the point.
    const zipCenter = makeEvent({ address: "5235 Union Hill Rd, Cumming, GA 30040", locationPrecision: "area", locationSource: "the center of ZIP code 30040", lat: 34.2234, lng: -84.1764 });
    const d = directionsFor(zipCenter)!;
    assert.match(d.google, /destination=5235%20Union%20Hill%20Rd/);
    assert.doesNotMatch(d.google + d.apple, /34\.2234|-84\.1764/);
  });

  test("sites shared after sign-up and multi-site programs get no directions; nor do events that have ended", () => {
    assert.equal(directionsFor(makeEvent({ locationPrecision: "undisclosed", lat: null, lng: null, address: null, locationNote: "n" })), null);
    assert.equal(directionsFor(makeEvent({ locationPrecision: "multiple", lat: null, lng: null, address: null })), null);
    const ended = makeEvent({ address: "1 Main St, Roswell, GA", startsAt: "2026-10-10T13:00:00.000Z", endsAt: "2026-10-10T15:00:00.000Z" });
    assert.equal(model(ended).directions, null);
  });

  test("across the catalog, directions only ever use the listing's own address or venue coordinates", () => {
    for (const o of getEvents()) {
      const d = directionsFor(o);
      if (!d) continue;
      const decoded = decodeURIComponent(new URL(d.google).searchParams.get("destination")!);
      if (o.address) assert.equal(decoded, o.address, o.id);
      else {
        assert.equal(o.locationPrecision, "place", o.id);
        assert.equal(decoded, `${o.lat},${o.lng}`, o.id);
      }
      assert.ok(d.google.startsWith("https://www.google.com/maps/dir/?api=1&destination=") && d.apple.startsWith("https://maps.apple.com/?daddr="), o.id);
    }
    // Every approximate listing without an address, and every unannounced one, has none.
    for (const o of getEvents().filter((x) => (x.locationPrecision === "area" && !x.address) || x.locationPrecision === "undisclosed")) {
      assert.equal(directionsFor(o), null, o.id);
    }
  });
});
