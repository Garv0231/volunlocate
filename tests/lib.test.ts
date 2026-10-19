import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildSampleEvents, SAMPLE_EVENT_IDS } from "@/data/sample-events";
import { AGE_NOT_LISTED, ageLabel, isAgeEligible } from "@/lib/age";
import type { CategoryId } from "@/lib/categories";
import { parseFavorites, toggleFavorite } from "@/lib/favorites";
import {
  applyFilters,
  DEFAULT_FILTERS,
  filtersToQuery,
  parseFilters,
  patchQuery,
  toggleCategory,
  type Filters,
} from "@/lib/filters";
import { distanceMiles, formatDistance, normalizeZip } from "@/lib/geo";
import { addDays, dateKey, formatTimeRange, weekday, zonedTime } from "@/lib/time";
import type { VolunteerEvent } from "@/lib/types";

const NY = "America/New_York";
const ALPHARETTA_30009 = { lat: 34.0781, lng: -84.3034 };

function makeEvent(overrides: Partial<VolunteerEvent> = {}): VolunteerEvent {
  return {
    id: "e1",
    title: "Creek Cleanup",
    summary: "Pick up litter",
    description: "",
    imageUrl: null,
    category: "environment",
    tags: [],
    startsAt: "2026-10-24T13:00:00.000Z",
    endsAt: "2026-10-24T15:00:00.000Z",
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

  test("are all upcoming relative to the build date", () => {
    for (const e of events) assert.ok(new Date(e.startsAt) > new Date("2026-10-19T23:59:00-04:00"));
  });
});
