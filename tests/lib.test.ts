import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildSampleEvents, SAMPLE_EVENT_IDS } from "@/data/sample-events";
import { AGE_NOT_LISTED, ageLabel, isAgeEligible } from "@/lib/age";
import type { CategoryId } from "@/lib/categories";
import { parseFavorites, toggleFavorite } from "@/lib/favorites";
import {
  applyFilters,
  DEFAULT_FILTERS,
  activeFilterCount,
  filtersToQuery,
  ongoingHiddenByDate,
  parseFilters,
  patchQuery,
  toggleCategory,
  type Filters,
} from "@/lib/filters";
import { distanceMiles, formatDistance, normalizeZip } from "@/lib/geo";
import { isCurrent, REVERIFY_AFTER_DAYS } from "@/lib/opportunities";
import {
  addDays,
  dateKey,
  formatDateRange,
  formatLongDateRange,
  formatTimeRange,
  weekday,
  zonedTime,
} from "@/lib/time";
import type { DatedOpportunity, OngoingOpportunity } from "@/lib/types";

const NY = "America/New_York";
const ALPHARETTA_30009 = { lat: 34.0781, lng: -84.3034 };

// Fields shared by both kinds of listing.
const BASE = {
  id: "e1",
  title: "Creek Cleanup",
  summary: "Pick up litter",
  description: "",
  imageUrl: null,
  category: "environment",
  tags: [],
  timeZone: NY,
  organizer: "Trail Friends",
  venueName: null,
  address: null,
  city: "Roswell",
  zip: "30075",
  lat: 34.0527,
  lng: -84.3916,
  minAge: null,
  maxAge: null,
  ageNote: null,
  signupUrl: "https://example.org/x",
  sourceUrl: null,
  collectionMethod: "sample",
  isCancelled: false,
  lastVerifiedAt: null,
} satisfies Omit<DatedOpportunity, "kind" | "startsAt" | "endsAt">;

function makeEvent(overrides: Partial<DatedOpportunity> = {}): DatedOpportunity {
  return {
    ...BASE,
    kind: "event",
    startsAt: "2026-10-24T13:00:00.000Z",
    endsAt: "2026-10-24T15:00:00.000Z",
    ...overrides,
  };
}

function makeOngoing(overrides: Partial<OngoingOpportunity> = {}): OngoingOpportunity {
  return {
    ...BASE,
    kind: "ongoing",
    id: "o1",
    title: "Pantry Shelf Stocker",
    schedule: "Weekly shifts, Tuesday–Saturday mornings",
    ...overrides,
  };
}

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

describe("sample events", () => {
  const events = buildSampleEvents("2026-10-19");

  test("are clearly marked as samples with placeholder signup links", () => {
    assert.equal(new Set(SAMPLE_EVENT_IDS).size, events.length);
    for (const e of events) {
      assert.equal(e.collectionMethod, "sample");
      assert.ok(e.signupUrl.startsWith("https://example.org/"), e.signupUrl);
    }
  });

  test("include events with unknown ages", () => {
    assert.ok(events.some((e) => e.minAge === null && e.maxAge === null));
  });

  test("dated samples are all upcoming relative to the build date", () => {
    for (const e of events) {
      if (e.kind === "event") assert.ok(new Date(e.startsAt) > new Date("2026-10-19T23:59:00-04:00"));
    }
  });

  test("include ongoing roles with a schedule and no verification claim", () => {
    const ongoing = events.filter((e) => e.kind === "ongoing");
    assert.ok(ongoing.length >= 2);
    for (const e of events) assert.equal(e.lastVerifiedAt, null);
    for (const e of ongoing) assert.ok(e.kind === "ongoing" && e.schedule.length > 0);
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
