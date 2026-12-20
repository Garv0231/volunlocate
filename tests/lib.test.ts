import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOG } from "@/data/catalog";
import { LISTINGS } from "@/data/listings";
import { AGE_NOT_LISTED, ageLabel, guardianLabel, isAgeEligible } from "@/lib/age";
import {
  AVAILABILITY_FRESH_DAYS,
  availabilityNotice,
  availabilityView,
  canSignUp,
  signupAction,
} from "@/lib/availability";
import { availabilityProblems, catalogProblems, isAllowedImageUrl, locationProblems } from "@/lib/catalog-rules";
import type { CategoryId } from "@/lib/categories";
import { eventWhen, locationPrecisionNote, locationSummary } from "@/lib/display";
import { parseFavorites, toggleFavorite } from "@/lib/favorites";
import {
  applyFilters,
  DEFAULT_FILTERS,
  activeFilterCount,
  filtersToQuery,
  isFilterSet,
  ongoingHiddenByDate,
  parseFilters,
  patchQuery,
  toggleCategory,
  type Filters,
} from "@/lib/filters";
import { distanceMiles, formatDistance, normalizeZip } from "@/lib/geo";
import { isCurrent, REVERIFY_AFTER_DAYS } from "@/lib/opportunities";
import { pageNumbers, paginate } from "@/lib/pagination";
import {
  addDays,
  dateKey,
  formatDateRange,
  formatLongDateRange,
  formatTimeRange,
  weekday,
  zonedTime,
} from "@/lib/time";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";
import { RETIRED } from "./fixtures/retired-listings";

const NY = "America/New_York";
const ALPHARETTA_30009 = { lat: 34.0781, lng: -84.3034 };

describe("geo", () => {
  test("distance between Alpharetta 30009 and Roswell 30075 centers is about 5 miles", () => {
    const miles = distanceMiles(ALPHARETTA_30009, { lat: 34.0527, lng: -84.3916 });
    assert.ok(miles > 5.2 && miles < 5.5, `got ${miles}`);
  });

  test("normalizeZip accepts 5-digit and ZIP+4, rejects everything else", () => {
    assert.equal(normalizeZip(" 30009 "), "30009");
    assert.equal(normalizeZip("30009-1234"), "30009");
    assert.equal(normalizeZip("3000"), null);
    assert.equal(normalizeZip("abcde"), null);
  });

  test("formatDistance rounds to whole miles", () => {
    assert.equal(formatDistance(0.4), "Under 1 mi");
    assert.equal(formatDistance(4.6), "5 mi");
  });
});

describe("time", () => {
  test("zonedTime handles daylight saving time", () => {
    assert.equal(zonedTime("2026-07-01", "09:00", NY).toISOString(), "2026-07-01T13:00:00.000Z");
    assert.equal(zonedTime("2026-12-01", "09:00", NY).toISOString(), "2026-12-01T14:00:00.000Z");
    // Normal times on the transition days themselves.
    assert.equal(zonedTime("2026-03-08", "09:00", NY).toISOString(), "2026-03-08T13:00:00.000Z");
    assert.equal(zonedTime("2026-11-01", "09:00", NY).toISOString(), "2026-11-01T14:00:00.000Z");
  });

  test("zonedTime resolves skipped and repeated DST times", () => {
    // 2:30 AM doesn't exist on the spring-forward night; it moves to 3:30 AM EDT.
    assert.equal(zonedTime("2026-03-08", "02:30", NY).toISOString(), "2026-03-08T07:30:00.000Z");
    // 1:30 AM happens twice on the fall-back night; the first (EDT) occurrence wins.
    assert.equal(zonedTime("2026-11-01", "01:30", NY).toISOString(), "2026-11-01T05:30:00.000Z");
  });

  test("dateKey uses the event time zone, not UTC", () => {
    assert.equal(dateKey(new Date("2026-10-19T03:30:00Z"), NY), "2026-10-18");
  });

  test("date key arithmetic", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(weekday("2026-10-18"), 0);
    assert.equal(weekday("2026-10-24"), 6);
  });

  test("formatTimeRange", () => {
    const at = (time: string) => zonedTime("2026-10-24", time, NY);
    assert.equal(formatTimeRange(at("09:00"), at("11:30"), NY), "9:00 – 11:30 AM");
    assert.equal(formatTimeRange(at("11:00"), at("13:00"), NY), "11:00 AM – 1:00 PM");
    assert.equal(formatTimeRange(at("09:00"), null, NY), "9:00 AM");
  });
});

describe("age", () => {
  test("labels, including unknown ages", () => {
    assert.equal(ageLabel({ minAge: null, maxAge: null }), AGE_NOT_LISTED);
    assert.equal(ageLabel({ minAge: 14, maxAge: null }), "Ages 14+");
    assert.equal(ageLabel({ minAge: 15, maxAge: 19 }), "Ages 15–19");
  });

  test("events without age info stay eligible", () => {
    assert.equal(isAgeEligible({ minAge: null, maxAge: null }, 13), true);
    assert.equal(isAgeEligible({ minAge: 16, maxAge: null }, 15), false);
    assert.equal(isAgeEligible({ minAge: 15, maxAge: 17 }, 18), false);
  });
});

describe("filters", () => {
  const now = new Date("2026-10-19T12:00:00Z"); // Monday

  test("query string round trip omits defaults and drops invalid values", () => {
    assert.equal(filtersToQuery(DEFAULT_FILTERS), "");
    const parsed = parseFilters(
      new URLSearchParams("zip=30009&radius=10&cat=hunger,bogus&age=99&when=week&sort=nearest"),
    );
    assert.deepEqual(parsed, {
      ...DEFAULT_FILTERS,
      zip: "30009",
      radius: 10,
      when: "week",
      categories: ["hunger"],
      sort: "nearest",
    });
    assert.deepEqual(parseFilters(new URLSearchParams(filtersToQuery(parsed))), parsed);
  });

  test("isFilterSet flags only filters changed from their defaults", () => {
    const keys = ["radius", "when", "type", "age", "sort"] as const;
    for (const key of keys) assert.equal(isFilterSet(DEFAULT_FILTERS, key), false, key);
    assert.equal(isFilterSet(parseFilters(new URLSearchParams("radius=15")), "radius"), false);
    assert.equal(isFilterSet({ ...DEFAULT_FILTERS, radius: null }, "radius"), true); // "Any distance"
    assert.equal(isFilterSet({ ...DEFAULT_FILTERS, radius: 10 }, "radius"), true);
    assert.equal(isFilterSet({ ...DEFAULT_FILTERS, when: "week" }, "when"), true);
    assert.equal(isFilterSet({ ...DEFAULT_FILTERS, type: "ongoing" }, "type"), true);
    assert.equal(isFilterSet({ ...DEFAULT_FILTERS, age: 14 }, "age"), true);
    assert.equal(isFilterSet({ ...DEFAULT_FILTERS, sort: "nearest" }, "sort"), true);
  });

  test("past events are hidden", () => {
    const past = makeEvent({ startsAt: "2026-10-18T13:00:00Z", endsAt: "2026-10-18T15:00:00Z" });
    assert.equal(applyFilters([past], DEFAULT_FILTERS, null, now).length, 0);
  });

  test("radius filter uses straight-line distance from the ZIP center", () => {
    const near = makeEvent({ id: "near" });
    const far = makeEvent({ id: "far", lat: 33.7927, lng: -84.448 }); // ~21 mi away
    const ids = applyFilters([near, far], { ...DEFAULT_FILTERS, radius: 10 }, ALPHARETTA_30009, now).map(
      (r) => r.event.id,
    );
    assert.deepEqual(ids, ["near"]);
  });

  test("age filter keeps events without age info", () => {
    const unknown = makeEvent({ id: "unknown" });
    const sixteen = makeEvent({ id: "16+", minAge: 16 });
    const ids = applyFilters([unknown, sixteen], { ...DEFAULT_FILTERS, age: 14 }, null, now).map(
      (r) => r.event.id,
    );
    assert.deepEqual(ids, ["unknown"]);
  });

  test("this weekend means the coming Saturday and Sunday", () => {
    const saturday = makeEvent({ id: "sat" }); // Sat Oct 24
    const wednesday = makeEvent({ id: "wed", startsAt: "2026-10-21T13:00:00Z", endsAt: null });
    const ids = applyFilters([saturday, wednesday], { ...DEFAULT_FILTERS, when: "weekend" }, null, now).map(
      (r) => r.event.id,
    );
    assert.deepEqual(ids, ["sat"]);
  });

  test("sorts by date by default and by distance when asked", () => {
    const soonFar = makeEvent({ id: "soon-far", startsAt: "2026-10-20T13:00:00Z", endsAt: null, lat: 34.2, lng: -84.1 });
    const laterNear = makeEvent({ id: "later-near" });
    const filters = { ...DEFAULT_FILTERS, radius: null };
    const order = (sort: "soonest" | "nearest") =>
      applyFilters([laterNear, soonFar], { ...filters, sort }, ALPHARETTA_30009, now).map((r) => r.event.id);
    assert.deepEqual(order("soonest"), ["soon-far", "later-near"]);
    assert.deepEqual(order("nearest"), ["later-near", "soon-far"]);
  });
});

describe("keyword search (regression: spaces were stripped while typing)", () => {
  const now = new Date("2026-10-19T12:00:00Z");
  const roundTrip = (query: string) =>
    parseFilters(new URLSearchParams(filtersToQuery({ ...DEFAULT_FILTERS, query }))).query;

  test("spaces typed so far survive the URL round trip", () => {
    assert.equal(roundTrip("food "), "food ");
    assert.equal(roundTrip("food bank"), "food bank");
    assert.equal(roundTrip("   "), "");
  });

  test("whitespace is trimmed only when matching", () => {
    const match = (query: string) =>
      applyFilters([makeEvent()], { ...DEFAULT_FILTERS, query }, null, now).length;
    assert.equal(match("  creek  "), 1);
    assert.equal(match("creek cleanup "), 1);
    assert.equal(match("creekcleanup"), 0);
  });
});

describe("rapid filter updates (regression: the second change overwrote the first)", () => {
  // Each update is applied to the URL produced by the previous one, the way
  // updateFilters reads window.location.search, rather than to a stale snapshot.
  const addCategory = (id: CategoryId) => (current: Filters) => ({
    categories: toggleCategory(current.categories, id),
  });

  test("two quick category toggles keep both", () => {
    let search = "zip=30009";
    search = patchQuery(search, addCategory("environment"));
    search = patchQuery(search, addCategory("animals"));
    assert.deepEqual(parseFilters(new URLSearchParams(search)).categories, ["environment", "animals"]);
    assert.equal(parseFilters(new URLSearchParams(search)).zip, "30009");
  });

  test("a category toggle followed by a date change keeps both", () => {
    const search = patchQuery(patchQuery("", addCategory("environment")), { when: "week" });
    const f = parseFilters(new URLSearchParams(search));
    assert.deepEqual([f.categories, f.when], [["environment"], "week"]);
  });

  test("a keyword commit doesn't undo a filter changed meanwhile", () => {
    const search = patchQuery(patchQuery("age=14", { radius: 5 }), { query: "food bank" });
    assert.deepEqual(parseFilters(new URLSearchParams(search)), {
      ...DEFAULT_FILTERS,
      age: 14,
      radius: 5,
      query: "food bank",
    });
  });

  test("toggleCategory adds and removes", () => {
    assert.deepEqual(toggleCategory(["hunger"], "animals"), ["hunger", "animals"]);
    assert.deepEqual(toggleCategory(["hunger", "animals"], "hunger"), ["animals"]);
  });
});

describe("favorites", () => {
  test("parseFavorites ignores malformed storage", () => {
    assert.deepEqual(parseFavorites(null), []);
    assert.deepEqual(parseFavorites("not json"), []);
    assert.deepEqual(parseFavorites('{"a":1}'), []);
    assert.deepEqual(parseFavorites('["a", 2, "a", "b"]'), ["a", "b"]);
  });

  test("toggleFavorite adds and removes", () => {
    assert.deepEqual(toggleFavorite(["a"], "b"), ["a", "b"]);
    assert.deepEqual(toggleFavorite(["a", "b"], "a"), ["b"]);
  });
});

describe("ongoing opportunities", () => {
  const now = new Date("2026-10-19T12:00:00Z"); // Monday
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const ids = (filters: Partial<typeof DEFAULT_FILTERS>, list = [makeEvent(), makeOngoing()]) =>
    applyFilters(list, { ...DEFAULT_FILTERS, radius: null, ...filters }, ALPHARETTA_30009, now).map(
      (r) => r.event.id,
    );

  test("are listed alongside dated events, after them when sorting by date", () => {
    assert.deepEqual(ids({}), ["e1", "o1"]);
  });

  test("the type filter narrows to dated events or ongoing roles", () => {
    assert.deepEqual(ids({ type: "event" }), ["e1"]);
    assert.deepEqual(ids({ type: "ongoing" }), ["o1"]);
  });

  test("date filters hide ongoing roles, and the hidden ones are counted", () => {
    const list = [makeEvent(), makeOngoing()];
    const weekend = { ...DEFAULT_FILTERS, radius: null, when: "weekend" as const };
    assert.deepEqual(ids({ when: "weekend" }), ["e1"]);
    assert.equal(ongoingHiddenByDate(list, weekend, null, now), 1);
    assert.equal(ongoingHiddenByDate(list, { ...weekend, when: "any" }, null, now), 0);
    // "Ongoing roles" ignores the date filter rather than showing nothing.
    assert.deepEqual(ids({ when: "weekend", type: "ongoing" }), ["o1"]);
  });

  test("nearest-first sorting mixes both kinds by distance", () => {
    const farEvent = makeEvent({ id: "far", lat: 34.2, lng: -84.1 });
    const nearRole = makeOngoing({ id: "near", lat: 34.078, lng: -84.303 });
    assert.deepEqual(ids({ sort: "nearest" }, [farEvent, nearRole]), ["near", "far"]);
    assert.deepEqual(ids({ sort: "soonest" }, [farEvent, nearRole]), ["far", "near"]);
  });

  test("keyword search matches the schedule", () => {
    assert.deepEqual(ids({ query: "saturday mornings" }), ["o1"]);
  });

  test("hide once not re-verified for longer than the re-verification window", () => {
    assert.equal(isCurrent(makeOngoing({ lastVerifiedAt: daysAgo(30) }), now), true);
    assert.equal(isCurrent(makeOngoing({ lastVerifiedAt: daysAgo(REVERIFY_AFTER_DAYS + 1) }), now), false);
    assert.equal(isCurrent(makeOngoing({ lastVerifiedAt: null }), now), true);
  });

  test("type filter round-trips through the URL and counts as active", () => {
    const parsed = parseFilters(new URLSearchParams("type=ongoing"));
    assert.equal(parsed.type, "ongoing");
    assert.equal(filtersToQuery(parsed), "type=ongoing");
    assert.equal(parseFilters(new URLSearchParams("type=bogus")).type, "all");
    assert.equal(activeFilterCount(parsed), 1);
  });
});

describe("multi-day events (regression: shown with start date only and dropped by date filters)", () => {
  const now = new Date("2026-10-19T12:00:00Z"); // Monday
  const exhibit = makeEvent({
    id: "exhibit",
    startsAt: zonedTime("2026-10-16", "10:00", NY).toISOString(),
    endsAt: zonedTime("2026-11-30", "17:00", NY).toISOString(),
  });

  test("an event in progress still matches this week and this weekend", () => {
    for (const when of ["week", "weekend", "month"] as const) {
      const found = applyFilters([exhibit], { ...DEFAULT_FILTERS, when }, null, now);
      assert.equal(found.length, 1, when);
    }
  });

  test("formatting shows the full date range", () => {
    const start = new Date(exhibit.startsAt);
    const end = new Date(exhibit.endsAt!);
    assert.equal(formatDateRange(start, end, NY), "Fri, Oct 16 – Mon, Nov 30");
    assert.equal(formatDateRange(start, null, NY), "Fri, Oct 16");
    assert.equal(
      formatLongDateRange(start, end, NY),
      "Friday, October 16, 2026 – Monday, November 30, 2026",
    );
    const overnightEnd = zonedTime("2026-10-17", "01:00", NY);
    const overnightStart = zonedTime("2026-10-16", "22:00", NY);
    assert.equal(formatDateRange(overnightStart, overnightEnd, NY), "Fri, Oct 16 – Sat, Oct 17");
    assert.equal(formatTimeRange(overnightStart, overnightEnd, NY), "10:00 PM – 1:00 AM");
  });
});

describe("location tiers", () => {
  const NOTE = "Sent to registered volunteers a week before.";
  const SOURCE = "the center of ZIP code 30075";

  test("exact and venue locations need coordinates", () => {
    assert.deepEqual(locationProblems(makeEvent()), []);
    assert.deepEqual(locationProblems(makeEvent({ locationPrecision: "place" })), []);
    assert.match(locationProblems(makeEvent({ lat: null, lng: null })).join(), /address listings need coordinates/);
    assert.match(locationProblems(makeEvent({ lng: null })).join(), /both be set or both be null/);
  });

  test("an approximate location must say which official boundary its coordinates are the center of", () => {
    assert.deepEqual(locationProblems(makeEvent({ locationPrecision: "area", locationSource: SOURCE })), []);
    assert.match(locationProblems(makeEvent({ locationPrecision: "area" })).join(), /need a locationSource/);
    assert.match(locationProblems(makeEvent({ locationPrecision: "area", locationSource: "  " })).join(), /need a locationSource/);
    assert.match(locationProblems(makeEvent({ locationSource: SOURCE })).join(), /only for "area"/);
  });

  test("a site that isn't announced never has coordinates, and says what the organizer states", () => {
    const unannounced = { locationPrecision: "undisclosed" as const, lat: null, lng: null, locationNote: NOTE };
    assert.deepEqual(locationProblems(makeEvent(unannounced)), []);
    assert.match(locationProblems(makeEvent({ ...unannounced, lat: 33.75, lng: -84.39 })).join(), /undisclosed listings never have coordinates/);
    assert.match(locationProblems(makeEvent({ ...unannounced, locationNote: undefined })).join(), /need a locationNote/);
    assert.match(locationProblems(makeEvent({ locationNote: NOTE })).join(), /only for "undisclosed"/);
  });

  test("multi-site programs never have coordinates (unchanged)", () => {
    assert.deepEqual(locationProblems(makeEvent({ locationPrecision: "multiple", lat: null, lng: null })), []);
    assert.match(locationProblems(makeEvent({ locationPrecision: "multiple" })).join(), /multiple listings never have coordinates/);
  });

  test("every approximate listing in the catalog says where its coordinates come from", () => {
    const approximate = CATALOG.filter((o) => o.locationPrecision === "area");
    assert.ok(approximate.length >= 2);
    for (const o of approximate) assert.match(o.locationSource ?? "", /^the center of ZIP code \d{5}\b/, o.id);
  });
});

describe("curated catalog", () => {
  const VERIFIED_ON = new Date("2026-10-18T23:59:00-04:00");

  test("passes every data-quality rule", () => {
    assert.deepEqual(catalogProblems(CATALOG), []);
  });

  test("has real listings of both kinds from several organizations", () => {
    const kinds = new Set(CATALOG.map((o) => o.kind));
    assert.deepEqual([...kinds].sort(), ["event", "ongoing"]);
    assert.ok(new Set(CATALOG.map((o) => o.organizer)).size >= 8);
    for (const o of CATALOG) assert.equal(o.collectionMethod, "curated", o.id);
  });

  test("never contained an event that had already ended when it was verified", () => {
    for (const o of CATALOG) {
      if (o.kind === "event") assert.ok(new Date(o.endsAt ?? o.startsAt) > VERIFIED_ON, o.id);
    }
  });

  test("every photo is credited and allowed by the image configuration", () => {
    for (const o of CATALOG) {
      if (!o.image) continue;
      assert.ok(isAllowedImageUrl(o.image.url), o.image.url);
      assert.ok(o.image.credit && o.image.alt, o.id);
    }
    assert.equal(isAllowedImageUrl("https://images.example.com/stock.jpg"), false);
    assert.equal(isAllowedImageUrl("https://www.acfb.org/wp-content/uploads/a.png?x=1"), false);
  });

  test("sign-up links go to each organization's own site or registration platform", () => {
    // The hosts each organizer publishes for registration (checked on their official pages).
    const officialHosts: Record<string, string[]> = {
      "North Fulton Community Charities": ["nfcc.volunteerhub.com"],
      "Atlanta Community Food Bank": ["acfb.volunteerhub.com"],
      "Meals by Grace": ["mealsbygrace.org"],
      "Chattahoochee Nature Center": ["evergreen.humanitru.com"],
      Furkids: ["furkids.volunteerhub.com"],
      "LifeLine Animal Project": ["app.betterimpact.com"],
      "Fulton County Library System": ["www.fulcolibrary.org"],
      "Forsyth County Public Library": ["forsythpl.org"],
      "Chattahoochee Riverkeeper": ["chattahoochee.org"],
      "Trees Atlanta": ["www.treesatlanta.org"],
      "Dunwoody Nature Center": ["dunwoodynature.app.neoncrm.com"],
      "Foster Care Support Foundation": ["www.fostercares.org"],
      "Keep Forsyth County Beautiful": ["www.keepforsythcountybeautiful.org"],
      FOCUS: ["focus-ga.my.site.com"],
      "Wellstar North Fulton Medical Center": ["www.wellstar.org"],
      "The Place": ["volunteer.theplacega.org"],
      "Solidarity Sandy Springs": ["app.initlive.com"],
      "Forsyth County Parks & Recreation": ["www.forsythco.com"],
      "City of Johns Creek": ["secure.rec1.com"],
      "Keep North Fulton Beautiful": ["keepnorthfultonbeautiful.org"],
    };
    for (const o of CATALOG) {
      const url = new URL(o.signup.url);
      assert.equal(url.protocol, "https:", o.id);
      assert.ok(officialHosts[o.organizer]?.includes(url.hostname), `${o.id}: ${url.hostname}`);
      assert.ok(o.signup.label.length > 0 && !/placeholder|sample/i.test(o.signup.label), o.id);
    }
  });

  test("dated Trees Atlanta listings link straight to that event's page", () => {
    const trees = LISTINGS.filter((o) => o.organizer === "Trees Atlanta");
    assert.ok(trees.length > 0);
    for (const o of trees) {
      assert.match(o.signup.url, /^https:\/\/www\.treesatlanta\.org\/get-involved\/events\/[A-Za-z0-9-]+$/);
      assert.equal(o.signup.url, o.sourceUrl);
    }
  });

  test("listings that need an account or application say so", () => {
    for (const o of CATALOG) {
      if (/volunteerhub|betterimpact|humanitru/.test(o.signup.url)) {
        assert.ok(o.signup.note && /account|application|shift/i.test(o.signup.note), o.id);
      }
    }
  });
});

describe("expired and announced-date events", () => {
  const sweep = CATALOG.find((o) => o.id === "sweep-the-hooch-2027");
  // 9 AM to noon Eastern on Oct 24.
  const restoration = makeEvent({ id: "restoration", startsAt: "2026-10-24T13:00:00.000Z", endsAt: "2026-10-24T16:00:00.000Z" });

  test("an event drops off once it ends", () => {
    assert.equal(isCurrent(restoration, new Date("2026-10-24T11:00:00-04:00")), true);
    assert.equal(isCurrent(restoration, new Date("2026-10-24T12:01:00-04:00")), false);
    const later = applyFilters([...CATALOG, restoration], DEFAULT_FILTERS, null, new Date("2026-10-25T12:00:00Z"));
    assert.ok(!later.some((r) => r.event.id === restoration.id));
  });

  test("a date-only event stays listed through its day and says the time isn't announced", () => {
    assert.ok(sweep && sweep.kind === "event");
    assert.equal(sweep.timeConfirmed, false);
    assert.equal(isCurrent(sweep, new Date("2027-03-20T20:00:00-04:00")), true);
    assert.equal(isCurrent(sweep, new Date("2027-03-21T00:30:00-04:00")), false);
    const when = eventWhen(sweep);
    assert.equal(when.date, "Sat, Mar 20");
    assert.equal(when.time, null);
  });

  test("a cancelled event stays visible with its cancelled flag rather than vanishing", () => {
    const cancelled = makeEvent({ id: "c", isCancelled: true });
    const results = applyFilters([cancelled], DEFAULT_FILTERS, null, new Date("2026-10-19T12:00:00Z"));
    assert.equal(results[0]?.event.isCancelled, true);
  });
});

describe("combined filters over the real catalog", () => {
  const now = new Date("2026-10-19T12:00:00Z");
  const run = (filters: Partial<typeof DEFAULT_FILTERS>) =>
    // The catalog as it was on that date, with the listings that have since ended.
    applyFilters([...CATALOG, ...RETIRED], { ...DEFAULT_FILTERS, ...filters }, ALPHARETTA_30009, now);

  test("ZIP + radius + ongoing + age 16 keeps only nearby ongoing roles a 16-year-old can do", () => {
    const results = run({ zip: "30009", radius: 15, type: "ongoing", age: 16 });
    assert.ok(results.some((r) => r.event.id === "nfcc-student-pantry-thrift"));
    assert.ok(!results.some((r) => r.event.id === "acfb-stone-mountain-community-food-center"), "21 mi away");
    for (const { event, distance } of results) {
      assert.equal(event.kind, "ongoing");
      assert.ok(event.locationPrecision === "multiple" || (distance !== null && distance <= 15), event.id);
      assert.ok(isAgeEligible(event, 16), event.id);
    }
  });

  test("an age filter excludes roles with a higher minimum age", () => {
    const ids = run({ age: 14, radius: null }).map((r) => r.event.id);
    assert.ok(!ids.includes("nfcc-student-pantry-thrift"), "NFCC is 16+");
    assert.ok(ids.includes("forsyth-library-summer-volunteen"), "VolunTEEN is 14+");
  });

  test("category + keyword + dated events narrow to matching Trees Atlanta plantings", () => {
    const results = run({ radius: null, type: "event", categories: ["environment"], query: "planting" });
    assert.ok(results.length > 0);
    for (const { event } of results) {
      assert.equal(event.kind, "event");
      assert.match(event.title, /Planting/);
    }
  });

  test("multi-site programs stay listed under a distance filter", () => {
    const ids = run({ radius: 5 }).map((r) => r.event.id);
    assert.ok(ids.includes("fulton-county-library-volunteer"));
    assert.ok(ids.includes("sweep-the-hooch-2027"));
  });

  test("results are paged after filtering, so later pages continue the same order", () => {
    const results = run({ radius: null });
    const first = paginate(results, 1, 12);
    const second = paginate(results, 2, 12);
    assert.equal(first.total, results.length);
    assert.deepEqual([...first.items, ...second.items], results.slice(0, 24));
  });
});

describe("pagination", () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);

  test("splits items into pages and reports the range shown", () => {
    const page = paginate(items, 3, 12);
    assert.deepEqual(page.items, [25]);
    assert.deepEqual([page.page, page.pageCount, page.total, page.first, page.last], [3, 3, 25, 25, 25]);
  });

  test("clamps out-of-range pages and handles no results", () => {
    assert.equal(paginate(items, 99, 12).page, 3);
    assert.equal(paginate(items, 0, 12).page, 1);
    const empty = paginate([], 2, 12);
    assert.deepEqual([empty.page, empty.pageCount, empty.first, empty.last], [1, 1, 0, 0]);
  });

  test("page numbers collapse long ranges", () => {
    assert.deepEqual(pageNumbers(1, 3), [1, 2, 3]);
    assert.deepEqual(pageNumbers(5, 9), [1, null, 4, 5, 6, null, 9]);
    assert.deepEqual(pageNumbers(3, 9), [1, 2, 3, 4, null, 9]);
  });

  test("the page lives in the URL, and changing a filter returns to page 1", () => {
    const onPage2 = patchQuery("zip=30009", { page: 2 });
    assert.equal(onPage2, "zip=30009&page=2");
    assert.equal(parseFilters(new URLSearchParams(onPage2)).page, 2);
    assert.equal(patchQuery(onPage2, { age: 16 }), "zip=30009&age=16");
    assert.equal(parseFilters(new URLSearchParams("page=abc")).page, 1);
  });
});

describe("listing labels", () => {
  test("age labels cover all-ages, recommended ages and notes", () => {
    assert.equal(ageLabel({ minAge: 0, maxAge: null }), "All ages");
    assert.equal(ageLabel({ minAge: null, maxAge: null, recommendedMinAge: 12 }), "Recommended 12+");
    assert.equal(ageLabel({ minAge: null, maxAge: null, ageNote: "Parent signs the form" }), "See age details");
    assert.equal(isAgeEligible({ minAge: null, maxAge: null }, 10), true, "recommended ages never exclude");
    assert.equal(guardianLabel(16), "Under 16 needs a parent");
    assert.equal(guardianLabel(null), null);
  });

  test("location summaries flag approximate, unannounced and multi-site locations", () => {
    assert.equal(locationSummary(makeEvent({ locationPrecision: "multiple" }), null), "Multiple locations");
    // Approximate: "About", and always labeled, with or without a ZIP code.
    const area = makeEvent({ locationPrecision: "area", locationSource: "the center of ZIP code 30075" });
    assert.equal(locationSummary(area, 6.2), "About 6 mi · Roswell · Approximate location");
    assert.equal(locationSummary(area, null), "Roswell · Approximate location");
    // Unannounced: never a distance, even if one were passed in.
    const unannounced = makeEvent({ locationPrecision: "undisclosed", lat: null, lng: null, city: "Usually inside I-285", locationNote: "Sent to registered volunteers a week before." });
    assert.equal(locationSummary(unannounced, null), "Location shared after sign-up · Usually inside I-285");
    assert.equal(locationSummary(unannounced, 3), "Location shared after sign-up · Usually inside I-285");
    // Exact and venue locations aren't flagged.
    assert.equal(locationSummary(makeEvent(), 6.2), "6 mi · Roswell");
    assert.equal(locationSummary(makeEvent({ locationPrecision: "place" }), 6.2), "6 mi · Roswell");
    assert.equal(locationSummary(makeEvent(), null), "Roswell");
  });

  test("the detail page explains approximate and unannounced locations in the source's terms", () => {
    const area = locationPrecisionNote(makeEvent({ locationPrecision: "area", locationSource: "the center of ZIP code 30075" }));
    assert.match(area ?? "", /^Approximate location: the map point is the center of ZIP code 30075, so the distance is approximate\./);
    const unannounced = locationPrecisionNote(makeEvent({ locationPrecision: "undisclosed", lat: null, lng: null, locationNote: "Sent to registered volunteers a week before." }));
    assert.equal(unannounced, "Sent to registered volunteers a week before. No distance is shown until the site is announced.");
    assert.equal(locationPrecisionNote(makeEvent()), null);
  });
});

describe("sign-up availability", () => {
  const OCT_19 = new Date("2026-10-19T16:00:00Z");
  // Wording that tells a student they can sign up for something right now.
  const SIGNUP_PROMISE = /choose a shift|register|sign up|apply|book/i;
  const find = (id: string) => {
    const o = CATALOG.find((x) => x.id === id);
    assert.ok(o, id);
    return o;
  };

  test("NFCC's student program stays listed but says no shifts are currently listed", () => {
    const nfcc = find("nfcc-student-pantry-thrift");
    assert.equal(isCurrent(nfcc, OCT_19), true, "a legitimate ongoing program isn't removed");
    const view = availabilityView(nfcc, OCT_19);
    assert.equal(view.status, "none-listed");
    assert.equal(view.label, "No openings listed");
    assert.match(view.detail, /There are no events at this time/);
    const notice = availabilityNotice(view, nfcc.kind);
    assert.match(notice ?? "", /No shifts are currently listed/);
    assert.match(notice ?? "", /check again later/);
    const action = signupAction(nfcc, OCT_19);
    assert.doesNotMatch(action.label, SIGNUP_PROMISE);
    assert.equal(action.label, "Check VolunteerHub for new openings");
    assert.equal(action.primary, false);
    assert.equal(action.note, null, "the 'choose a shift' instructions are hidden");
  });

  test("unverified listings say openings aren't confirmed instead of guessing", () => {
    const furkids = find("furkids-cat-shelter-caretaker");
    const view = availabilityView(furkids, OCT_19);
    assert.equal(view.status, "unverified");
    assert.equal(view.label, "Openings not confirmed");
    assert.equal(view.checkedOn, null);
    assert.match(view.detail, /haven't confirmed/);
    assert.equal(availabilityNotice(view, furkids.kind), null);
    const action = signupAction(furkids, OCT_19);
    assert.equal(action.label, "See what's open on VolunteerHub");
    assert.equal(action.primary, false);
  });

  test("VolunteerHub shift calendars are never marked open without a hand check", () => {
    const hub = CATALOG.filter((o) => o.signup.url.includes(".volunteerhub.com/"));
    assert.equal(hub.length, 6);
    for (const o of hub) {
      assert.ok(o.availability.status === "unverified" || o.availability.checkedAt !== null, o.id);
      assert.notEqual(o.availability.status, "open", `${o.id}: not checkable automatically`);
    }
  });

  test("no listing promises a sign-up unless the check found one open", () => {
    for (const o of CATALOG) {
      const { status } = availabilityView(o, OCT_19);
      const action = signupAction(o, OCT_19);
      if (canSignUp(status)) {
        assert.equal(action.label, o.signup.label, o.id);
        assert.equal(action.primary, true, o.id);
      } else {
        assert.doesNotMatch(action.label, SIGNUP_PROMISE, o.id);
        assert.equal(action.primary, false, o.id);
      }
    }
  });

  test("a full event stays listed and points to the event page for openings", () => {
    const planting = makeEvent({
      id: "full-planting",
      startsAt: "2026-11-07T14:00:00.000Z",
      endsAt: "2026-11-07T17:00:00.000Z",
      availability: { status: "full", checkedAt: "2026-10-19", detail: "Every volunteer spot was taken. Check the event page in case a spot opens up." },
    });
    const view = availabilityView(planting, OCT_19);
    assert.equal(view.status, "full");
    assert.match(availabilityNotice(view, planting.kind) ?? "", /full/);
    assert.equal(signupAction(planting, OCT_19).label, "Check Trees Atlanta for openings");
    assert.equal(applyFilters([...CATALOG, planting], DEFAULT_FILTERS, null, OCT_19).some((r) => r.event.id === planting.id), true);
  });

  test("waitlists and not-yet-open programs explain their status", () => {
    const library = find("fulton-county-library-volunteer");
    assert.equal(availabilityView(library, OCT_19).status, "waitlist");
    assert.equal(signupAction(library, OCT_19).label, "Apply for the waitlist");
    const sweep = find("sweep-the-hooch-2027");
    const view = availabilityView(sweep, OCT_19);
    assert.equal(view.status, "not-yet-open");
    assert.match(view.detail, /February 2027/);
    assert.equal(signupAction(sweep, OCT_19).label, "View details on Chattahoochee Riverkeeper's site");
  });

  test("an open status expires: events after 7 days, ongoing roles after 14", () => {
    const event = makeEvent({ startsAt: "2026-12-05T14:00:00Z", endsAt: "2026-12-05T17:00:00Z" });
    assert.equal(AVAILABILITY_FRESH_DAYS.open.event, 7);
    assert.equal(availabilityView(event, new Date("2026-10-26T11:00:00Z")).status, "open");
    const stale = availabilityView(event, new Date("2026-10-27T13:00:00Z"));
    assert.equal(stale.status, "unverified");
    assert.equal(stale.outdated, true);
    assert.match(stale.detail, /When last checked on Monday, October 19, 2026: sign-up open/);
    assert.match(stale.detail, /may have changed/);
    assert.equal(signupAction(event, new Date("2026-10-27T13:00:00Z")).primary, false);

    const role = makeOngoing();
    assert.equal(availabilityView(role, new Date("2026-11-01T12:00:00Z")).status, "open");
    assert.equal(availabilityView(role, new Date("2026-11-03T13:00:00Z")).status, "unverified");
  });

  test("a 'no openings' result also expires rather than being shown as current forever", () => {
    const role = makeOngoing({ availability: { status: "none-listed", checkedAt: "2026-10-19", detail: "No events." } });
    const later = availabilityView(role, new Date("2026-11-10T12:00:00Z"));
    assert.equal(later.status, "unverified");
    assert.match(later.detail, /no openings listed/);
  });

  test("catalog rules require a check date for checked statuses and forbid one for unverified", () => {
    const ok = makeOngoing();
    assert.deepEqual(availabilityProblems(ok), []);
    const openWithoutDate = makeOngoing({ availability: { status: "open", checkedAt: null, detail: "Open." } });
    assert.equal(availabilityProblems(openWithoutDate).length, 1);
    const noneWithoutDate = makeOngoing({ availability: { status: "none-listed", checkedAt: null, detail: "x" } });
    assert.equal(availabilityProblems(noneWithoutDate).length, 1);
    const unverifiedWithDate = makeOngoing({
      availability: { status: "unverified", checkedAt: "2026-10-19", detail: "Couldn't check." },
    });
    assert.equal(availabilityProblems(unverifiedWithDate).length, 1);
    const emptyDetail = makeOngoing({ availability: { status: "unverified", checkedAt: null, detail: " " } });
    assert.equal(availabilityProblems(emptyDetail).length, 1);
    assert.deepEqual(catalogProblems(CATALOG), []);
  });
});

describe("corrections from the October 19 sign-up audit", () => {
  test("LifeLine links students to its youth application, not the 18+ form", () => {
    const lifeline = CATALOG.find((o) => o.id === "lifeline-fulton-county-animal-services");
    assert.ok(lifeline);
    assert.equal(new URL(lifeline.signup.url).searchParams.get("ApplicationFormNumber"), "2");
    assert.match(lifeline.signup.note ?? "", /youth application \(ages 10–17\)/);
  });

  test("Trees Atlanta projects marked 12 and up exclude younger volunteers", () => {
    const twelveUp = [...CATALOG, ...RETIRED].filter((o) => o.organizer === "Trees Atlanta" && o.minAge === 12).map((o) => o.id);
    assert.deepEqual(twelveUp.sort(), [
      "trees-atlanta-memorial-park-restoration-2026-12-12",
      "trees-atlanta-morningside-restoration-2026-12-05",
    ]);
    const forTen = applyFilters([...CATALOG, ...RETIRED], { ...DEFAULT_FILTERS, age: 10 }, null, new Date("2026-10-19T12:00:00Z"));
    assert.ok(!forTen.some((r) => twelveUp.includes(r.event.id)));
  });
});

describe("catalog expansion (2026-10-23)", () => {
  const OCT_23 = new Date("2026-10-23T16:00:00Z");
  const find = (id: string) => {
    const o = [...CATALOG, ...RETIRED].find((x) => x.id === id);
    assert.ok(o, id);
    return o;
  };

  test("an event found full by a later hand check is shown as full, without a sign-up promise", () => {
    // Like Piedmont Park on Oct 31: open on Oct 19, FULL when re-checked in a browser on Oct 23.
    const planting = makeEvent({
      id: "rechecked-planting",
      startsAt: "2026-10-31T13:00:00.000Z",
      endsAt: "2026-10-31T16:00:00.000Z",
      availability: { status: "full", checkedAt: "2026-10-23", detail: "Every volunteer spot was taken. Check the event page in case a spot opens up." },
    });
    const view = availabilityView(planting, OCT_23);
    assert.equal(view.status, "full");
    assert.equal(view.outdated, false);
    assert.equal(signupAction(planting, OCT_23).label, "Check Trees Atlanta for openings");
    assert.equal(isCurrent(planting, OCT_23), true, "a full event stays listed");
  });

  test("new listings carry their stated age and guardian rules", () => {
    const dunwoody = find("dunwoody-nature-center-second-saturday-2026-12-12");
    assert.equal(dunwoody.kind, "event");
    assert.equal(dunwoody.minAge, 0);
    assert.equal(dunwoody.guardianRequiredUnder, null, "the center doesn't define 'children'");
    assert.match(dunwoody.ageNote ?? "", /accompanied by an adult/);
    const foster = find("foster-care-support-foundation-volunteer");
    assert.equal(foster.minAge, null);
    assert.equal(foster.guardianRequiredUnder, 16);
    const focus = find("focus-volunteer");
    assert.equal(focus.minAge, 14);
    assert.equal(isAgeEligible(focus, 13), false);
    assert.equal(isAgeEligible(focus, 14), true);
  });

  test("only the Dunwoody date is marked open; the ongoing roles don't claim open shifts", () => {
    assert.equal(find("dunwoody-nature-center-second-saturday-2026-12-12").availability.status, "open");
    assert.equal(find("foster-care-support-foundation-volunteer").availability.status, "unverified");
    assert.equal(find("focus-volunteer").availability.status, "unverified");
  });
});
