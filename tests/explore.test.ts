import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { CATEGORIES } from "@/lib/categories";
import {
  DEFAULT_FILTERS,
  activeFilterCount,
  activeFilters,
  applyFilters,
  categoryFacets,
  parseFilters,
  patchQuery,
  type Filters,
  unannouncedHiddenByRadius,
  formatDateKey,
  ongoingHiddenByDate,
  parseDateKey,
  filtersToQuery,
  radiusChoices,
} from "@/lib/filters";
import { showBackToTop } from "@/lib/navigation";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// Homepage exploration: category counts, active-filter chips and the URL. All
// listings are synthetic, so these tests don't depend on the live catalog.

const NOW = new Date("2026-10-20T12:00:00Z");
const ROSWELL = { lat: 34.0527, lng: -84.3916 }; // where the fixtures are
const DOWNTOWN = { lat: 33.749, lng: -84.388 }; // about 21 miles south

const EVENTS = [
  makeEvent({ id: "env-roswell", category: "environment" }), // Sat Oct 24, Roswell
  makeEvent({ id: "env-downtown", category: "environment", ...DOWNTOWN }),
  makeEvent({
    id: "env-ended",
    category: "environment",
    startsAt: "2026-10-10T13:00:00.000Z",
    endsAt: "2026-10-10T15:00:00.000Z",
  }),
  makeOngoing({ id: "hunger-all-ages", category: "hunger" }),
  makeOngoing({ id: "hunger-16-up", category: "hunger", minAge: 16 }),
  // Not re-verified for more than 90 days, so it isn't shown.
  makeOngoing({ id: "animals-stale", category: "animals", lastVerifiedAt: "2026-01-01" }),
  makeEvent({ id: "community-park", category: "community", title: "Park Cleanup" }),
];

const facet = (filters: Filters, id: string, origin = null as typeof ROSWELL | null) =>
  categoryFacets(EVENTS, filters, origin, NOW).find((f) => f.id === id)!;

describe("category counts", () => {
  const combos: [string, Filters, typeof ROSWELL | null][] = [
    ["no filters", DEFAULT_FILTERS, null],
    ["within 5 miles of Roswell", { ...DEFAULT_FILTERS, zip: "30075", radius: 5 }, ROSWELL],
    ["age 14", { ...DEFAULT_FILTERS, age: 14 }, null],
    ["ongoing roles", { ...DEFAULT_FILTERS, type: "ongoing" }, null],
    ["this weekend", { ...DEFAULT_FILTERS, when: "weekend" }, null],
    ["keyword", { ...DEFAULT_FILTERS, query: "creek" }, null],
  ];

  test("each count equals the results of selecting only that category", () => {
    for (const [name, filters, origin] of combos) {
      for (const f of categoryFacets(EVENTS, filters, origin, NOW)) {
        const shown = applyFilters(EVENTS, { ...filters, categories: [f.id] }, origin, NOW).length;
        assert.equal(f.count, shown, `${name}: ${f.id}`);
      }
    }
  });

  test("counts add up to the unfiltered total, so nothing is counted twice", () => {
    for (const [name, filters, origin] of combos) {
      const sum = categoryFacets(EVENTS, filters, origin, NOW).reduce((total, f) => total + f.count, 0);
      assert.equal(sum, applyFilters(EVENTS, filters, origin, NOW).length, name);
    }
  });

  test("ended events and stale roles aren't counted", () => {
    assert.equal(facet(DEFAULT_FILTERS, "environment").count, 2, "the ended Oct 10 event is left out");
    assert.equal(facet(DEFAULT_FILTERS, "animals").count, 0);
  });

  test("counts follow the other filters, including distance and age", () => {
    assert.equal(facet({ ...DEFAULT_FILTERS, zip: "30075", radius: 5 }, "environment", ROSWELL).count, 1);
    assert.equal(facet({ ...DEFAULT_FILTERS, age: 14 }, "hunger").count, 1);
    // Selecting a category doesn't change the other categories' counts.
    assert.equal(facet({ ...DEFAULT_FILTERS, categories: ["hunger"] }, "environment").count, 2);
  });

  test("categories with no current listings are hidden, but every definition is kept", () => {
    const facets = categoryFacets(EVENTS, DEFAULT_FILTERS, null, NOW);
    assert.equal(facets.length, CATEGORIES.length);
    assert.deepEqual(
      facets.filter((f) => f.visible).map((f) => f.id),
      ["environment", "hunger", "community"],
    );
    // Hidden only for lack of current listings, not because of other filters.
    assert.equal(facet({ ...DEFAULT_FILTERS, query: "nothing matches" }, "hunger").visible, true);
  });

  test("a selected category stays visible, with its count, so it can be removed", () => {
    const fromLink = parseFilters(new URLSearchParams("cat=seniors"));
    assert.deepEqual(fromLink.categories, ["seniors"], "existing category URLs still parse");
    const seniors = facet(fromLink, "seniors");
    assert.deepEqual([seniors.visible, seniors.selected, seniors.count], [true, true, 0]);
    assert.equal(applyFilters(EVENTS, fromLink, null, NOW).length, 0);
  });
});

describe("active filters", () => {
  const ALL: Filters = {
    ...DEFAULT_FILTERS,
    zip: "30009",
    radius: 25,
    type: "event",
    when: "month",
    age: 14,
    hours: true,
    query: "  trees ",
    categories: ["environment", "community"],
    sort: "nearest",
  };

  test("one chip per active filter, matching the filter count; sorting and the ZIP aren't chips", () => {
    assert.deepEqual(
      activeFilters(ALL).map((a) => a.label),
      ["“trees”", "Within 25 mi", "Dated events", "Next 30 days", "Age 14", "Documents service hours", "Environment", "Community"],
    );
    const samples: Filters[] = [
      DEFAULT_FILTERS,
      ALL,
      { ...DEFAULT_FILTERS, sort: "nearest", zip: "30009" },
      { ...DEFAULT_FILTERS, radius: null }, // distance without a ZIP isn't in use
      { ...DEFAULT_FILTERS, zip: "30009", radius: null },
      { ...DEFAULT_FILTERS, age: 18, query: " " },
    ];
    for (const f of samples) assert.equal(activeFilters(f).length, activeFilterCount(f), JSON.stringify(f));
    assert.equal(activeFilters({ ...DEFAULT_FILTERS, zip: "30009", radius: null })[0].label, "Any distance");
    assert.equal(activeFilters({ ...DEFAULT_FILTERS, age: 18 })[0].label, "Age 18+");
  });

  test("removing a chip removes exactly that filter and keeps the rest", () => {
    const search = patchQuery("", () => ALL);
    for (const chip of activeFilters(ALL)) {
      const after = parseFilters(new URLSearchParams(patchQuery(search, chip.remove)));
      const remaining = activeFilters(after).map((a) => a.key);
      assert.deepEqual(
        remaining,
        activeFilters(ALL).map((a) => a.key).filter((k) => k !== chip.key),
        chip.key,
      );
      assert.equal(after.zip, "30009", `${chip.key}: the ZIP stays`);
      assert.equal(after.sort, "nearest", `${chip.key}: sorting stays`);
    }
  });

  test("Clear all removes every filter in the URL, keeping only the ZIP code (Service hours bug, 2026-11-28)", () => {
    const search = patchQuery("", () => ALL);
    assert.match(search, /(^|&)hours=1(&|$)/);
    const cleared = patchQuery(search, (current) => ({ ...DEFAULT_FILTERS, zip: current.zip }));
    assert.equal(cleared, "zip=30009");
    // Every parameter a filter can write is recognized as a filter, so resetting to
    // the defaults leaves nothing behind.
    assert.equal(patchQuery(search, () => DEFAULT_FILTERS), "");
  });

  test("the Service hours chip toggles off", () => {
    const on = patchQuery("zip=30009", (current) => ({ hours: !current.hours }));
    assert.equal(on, "zip=30009&hours=1");
    const off = patchQuery(on, (current) => ({ hours: !current.hours }));
    assert.equal(off, "zip=30009");
  });

  test("removing two category chips in quick succession removes both", () => {
    let search = patchQuery("", () => ALL);
    const [environment, community] = activeFilters(ALL).filter((a) => a.key.startsWith("cat:"));
    search = patchQuery(search, environment.remove);
    search = patchQuery(search, community.remove);
    assert.deepEqual(parseFilters(new URLSearchParams(search)).categories, []);
  });
});

describe("URLs keep parameters that aren't filters", () => {
  test("a campaign tag or other parameter survives filter changes, after the filters", () => {
    assert.equal(
      patchQuery("zip=30009&utm_source=newsletter&ref=a&ref=b", { age: 16 }),
      "zip=30009&age=16&utm_source=newsletter&ref=a&ref=b",
    );
    assert.equal(patchQuery("x=1&zip=30009&age=14", (c) => ({ ...DEFAULT_FILTERS, zip: c.zip })), "zip=30009&x=1");
  });

  test("filter parameters are still normalized and never duplicated", () => {
    assert.equal(patchQuery("age=99&radius=7&x=1", {}), "x=1", "invalid values are dropped as before");
    assert.equal(patchQuery("cat=hunger&x=1", { categories: ["animals"] }), "cat=animals&x=1");
    assert.equal(patchQuery("zip=30009&page=3&x=1", { age: 14 }), "zip=30009&age=14&x=1", "back to page 1");
  });
});

describe("events whose site isn't announced", () => {
  // A cleanup whose site is sent to registered volunteers: no coordinates, ever.
  const unannounced = makeEvent({
    id: "river-unannounced",
    category: "environment",
    lat: null,
    lng: null,
    locationPrecision: "undisclosed",
    city: "Usually inside I-285",
    locationNote: "Sent to registered volunteers a week before.",
  });
  const events = [...EVENTS, unannounced];
  const within = { ...DEFAULT_FILTERS, zip: "30075", radius: 15 } satisfies Filters;
  const ids = (filters: Filters, origin: typeof ROSWELL | null) => applyFilters(events, filters, origin, NOW).map((r) => r.event.id);

  test("a distance search never counts them as nearby, but says how many it left out", () => {
    assert.ok(!ids(within, ROSWELL).includes(unannounced.id));
    assert.equal(unannouncedHiddenByRadius(events, within, ROSWELL, NOW), 1);
    // Other filters still apply to the count.
    assert.equal(unannouncedHiddenByRadius(events, { ...within, categories: ["hunger"] }, ROSWELL, NOW), 0);
  });

  test("with any distance, or no ZIP code, they're shown, after every located listing when sorted by distance", () => {
    const any = { ...within, radius: null, sort: "nearest" } satisfies Filters;
    const shown = applyFilters(events, any, ROSWELL, NOW);
    assert.equal(shown.at(-1)?.event.id, unannounced.id);
    assert.equal(shown.at(-1)?.distance, null);
    assert.equal(unannouncedHiddenByRadius(events, any, ROSWELL, NOW), 0);
    assert.ok(ids(DEFAULT_FILTERS, null).includes(unannounced.id));
    assert.equal(unannouncedHiddenByRadius(events, DEFAULT_FILTERS, null, NOW), 0);
  });

  test("multi-site programs are still shown inside a distance search (unchanged)", () => {
    const multi = makeEvent({ id: "multi", lat: null, lng: null, locationPrecision: "multiple" });
    assert.ok(applyFilters([multi], within, ROSWELL, NOW).some((r) => r.event.id === "multi"));
  });
});

describe("distance choices follow the ZIP code and the other filters", () => {
  const near = { ...DEFAULT_FILTERS, zip: "30075", radius: 15 } satisfies Filters;
  const counts = (filters: Filters, origin = ROSWELL as typeof ROSWELL | null) =>
    radiusChoices(EVENTS, filters, origin, NOW).map((c) => [c.radius, c.count]);

  test("each distance's count is what choosing it would show; Any distance is always offered, last", () => {
    const choices = radiusChoices(EVENTS, near, ROSWELL, NOW);
    assert.equal(choices.at(-1)?.radius, null);
    for (const c of choices) {
      assert.equal(c.count, applyFilters(EVENTS, { ...near, radius: c.radius }, ROSWELL, NOW).length, String(c.radius));
    }
    // Roswell fixtures are under a mile away and downtown is about 21 miles: 5–15 mi show the Roswell ones,
    // 25 and 50 also show downtown, and Any shows everything current.
    assert.deepEqual(counts(near), [[5, 4], [10, 4], [15, 4], [25, 5], [50, 5], [null, 5]]);
  });

  test("the selected distance never hides its own alternatives", () => {
    assert.deepEqual(counts({ ...near, radius: 5 }), counts({ ...near, radius: 50 }));
    assert.deepEqual(counts({ ...near, radius: null }), counts(near));
  });

  test("distances with nothing to show are dropped, except the one selected; larger ones are kept", () => {
    // Only the downtown event matches this keyword, about 21 miles away.
    const downtownOnly = { ...near, radius: null, categories: ["environment" as const], query: "" };
    const far = radiusChoices(EVENTS.filter((e) => e.id === "env-downtown"), downtownOnly, ROSWELL, NOW);
    assert.deepEqual(far.map((c) => c.radius), [25, 50, null]);
    // With the default 15 mi selected, it stays visible (with 0) so the control can show it.
    const defaultSelected = radiusChoices(EVENTS.filter((e) => e.id === "env-downtown"), { ...downtownOnly, radius: 15 }, ROSWELL, NOW);
    assert.deepEqual(defaultSelected.map((c) => [c.radius, c.count]), [[15, 0], [25, 1], [50, 1], [null, 1]]);
    const selected = radiusChoices(EVENTS.filter((e) => e.id === "env-downtown"), { ...downtownOnly, radius: 5 }, ROSWELL, NOW);
    assert.deepEqual(selected.map((c) => [c.radius, c.count]), [[5, 0], [25, 1], [50, 1], [null, 1]]);
  });

  test("other filters change the counts the same way they change the results", () => {
    assert.deepEqual(counts({ ...near, categories: ["hunger"] }), [[5, 2], [10, 2], [15, 2], [25, 2], [50, 2], [null, 2]]);
    assert.deepEqual(counts({ ...near, query: "zzz-nothing" }), [[15, 0], [null, 0]]);
  });

  test("unannounced sites count only under Any distance, multi-site programs under every distance", () => {
    const unannounced = makeEvent({ id: "u", lat: null, lng: null, locationPrecision: "undisclosed", locationNote: "n", city: "Inside I-285" });
    const multi = makeEvent({ id: "m", lat: null, lng: null, locationPrecision: "multiple" });
    const choices = radiusChoices([unannounced, multi], near, ROSWELL, NOW);
    assert.deepEqual(choices.map((c) => [c.radius, c.count]), [[5, 1], [10, 1], [15, 1], [25, 1], [50, 1], [null, 2]]);
  });
});

describe("a specific date", () => {
  const onDate = (date: string, events = EVENTS) =>
    applyFilters(events, { ...DEFAULT_FILTERS, date }, null, NOW).map((r) => r.event.id).sort();

  test("dates are read as calendar dates, and only real ones", () => {
    assert.equal(parseDateKey("2026-10-24"), "2026-10-24");
    for (const bad of ["2026-02-30", "2026-13-01", "24-10-2026", "2026-10-24T00:00", "", null]) assert.equal(parseDateKey(bad), null, String(bad));
    // Shown as that calendar day, never shifted a day by time zones.
    assert.equal(formatDateKey("2026-10-24"), "Sat, Oct 24");
    assert.equal(formatDateKey("2026-12-31"), "Thu, Dec 31");
  });

  test("events on that date match; ongoing roles have no date, as with the other date filters", () => {
    assert.deepEqual(onDate("2026-10-24"), ["community-park", "env-downtown", "env-roswell"]);
    assert.deepEqual(onDate("2026-10-25"), []);
    // The hidden ongoing roles are counted, so the page can offer to show them.
    assert.equal(ongoingHiddenByDate(EVENTS, { ...DEFAULT_FILTERS, date: "2026-10-24" }, null, NOW), 2);
  });

  test("a multi-day event matches every day it spans, in Eastern Time", () => {
    const fair = makeEvent({ id: "fair", startsAt: "2026-10-30T13:00:00.000Z", endsAt: "2026-11-01T21:00:00.000Z" });
    assert.deepEqual(onDate("2026-10-30", [fair]), ["fair"]);
    assert.deepEqual(onDate("2026-10-31", [fair]), ["fair"]);
    assert.deepEqual(onDate("2026-11-01", [fair]), ["fair"]);
    assert.deepEqual(onDate("2026-11-02", [fair]), []);
    // An evening event at 11 PM Eastern is on that Eastern date, though it's the next day in UTC.
    const late = makeEvent({ id: "late", startsAt: "2026-10-28T03:00:00.000Z", endsAt: "2026-10-28T03:30:00.000Z" });
    assert.deepEqual(onDate("2026-10-27", [late]), ["late"]);
    assert.deepEqual(onDate("2026-10-28", [late]), []);
  });

  test("each occurrence of a repeating event is its own listing, so the right one matches", () => {
    const series = ["2026-10-24", "2026-11-14", "2026-12-12"].map((d, i) =>
      makeEvent({ id: `workday-${i}`, startsAt: `${d}T13:30:00.000Z`, endsAt: `${d}T17:00:00.000Z` }),
    );
    assert.deepEqual(onDate("2026-11-14", series), ["workday-1"]);
  });

  test("it replaces the date ranges, lives in the URL, and has a removable chip", () => {
    const f = parseFilters(new URLSearchParams("date=2026-10-24&when=week&zip=30075"));
    assert.equal(f.date, "2026-10-24");
    assert.equal(f.when, "any", "only one date filter is in effect");
    assert.equal(filtersToQuery(f), "zip=30075&date=2026-10-24");
    assert.equal(patchQuery("date=2026-10-24&cat=hunger", { date: null }), "cat=hunger");
    assert.equal(patchQuery("when=week", { date: "2026-10-24", when: "any" }), "date=2026-10-24");
    assert.equal(parseFilters(new URLSearchParams("date=2026-02-30")).date, null, "an invalid date is ignored");
    const chip = activeFilters(f).find((c) => c.key === "date")!;
    assert.equal(chip.label, "On Sat, Oct 24");
    assert.deepEqual(chip.remove, { date: null });
    assert.equal(activeFilterCount(f), 1);
  });

  test("the existing date ranges still work as before", () => {
    const week = applyFilters(EVENTS, { ...DEFAULT_FILTERS, when: "week" }, null, NOW).map((r) => r.event.id).sort();
    assert.deepEqual(week, ["community-park", "env-downtown", "env-roswell"]);
    const weekend = applyFilters(EVENTS, { ...DEFAULT_FILTERS, when: "weekend" }, null, NOW).map((r) => r.event.id).sort();
    assert.deepEqual(weekend, ["community-park", "env-downtown", "env-roswell"]);
    assert.equal(applyFilters(EVENTS, DEFAULT_FILTERS, null, NOW).length, 5);
  });
});

describe("navigation", () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

  test("the logo is a plain link to the main page, with no filters, from every page", () => {
    const header = read("src/components/header.tsx");
    assert.match(header, /<Link href="\/" className="rounded-xl">/);
    assert.match(header, /<span className="sr-only">, home<\/span>/, "its name starts with the visible text");
    assert.doesNotMatch(header, /preventDefault|scrollTo/, "it never intercepts the click");
  });

  test("a back-to-top arrow appears once you're well down any page", () => {
    assert.equal(showBackToTop(0, 800), false);
    assert.equal(showBackToTop(1200, 800), false, "one and a half screens isn't far enough");
    assert.equal(showBackToTop(1201, 800), true);
    assert.equal(showBackToTop(5000, 0), false, "no viewport measured yet");
    assert.match(read("src/app/layout.tsx"), /<BackToTop \/>/, "on every page");
  });

  test("without a ZIP code, results are strictly soonest first, wherever they are", () => {
    const farEarly = makeEvent({ id: "far-early", ...DOWNTOWN, startsAt: "2026-10-22T13:00:00.000Z", endsAt: "2026-10-22T15:00:00.000Z" });
    const nearLater = makeEvent({ id: "near-later", ...ROSWELL, startsAt: "2026-11-07T13:00:00.000Z", endsAt: "2026-11-07T15:00:00.000Z" });
    const ids = applyFilters([nearLater, farEarly], { ...DEFAULT_FILTERS, radius: null }, null, NOW).map((r) => r.event.id);
    assert.deepEqual(ids, ["far-early", "near-later"]);
  });
});

describe("date ranges include their last day (Next 7 days bug, 2026-11-28)", () => {
  // Saturday, November 28, 2026, 10 AM Eastern.
  const SAT = new Date("2026-11-28T15:00:00Z");
  const on = (id: string, day: string) => makeEvent({ id, startsAt: `${day}T14:00:00.000Z`, endsAt: `${day}T17:00:00.000Z` });
  const ids = (when: "week" | "month", events: ReturnType<typeof makeEvent>[]) =>
    applyFilters(events, { ...DEFAULT_FILTERS, radius: null, when }, null, SAT).map((r) => r.event.id);

  test("Next 7 days runs through the same weekday a week from today", () => {
    assert.deepEqual(ids("week", [on("today", "2026-11-28"), on("dec5", "2026-12-05"), on("dec6", "2026-12-06")]), ["today", "dec5"]);
  });

  test("Next 30 days runs through the day 30 days from today", () => {
    assert.deepEqual(ids("month", [on("dec28", "2026-12-28"), on("dec29", "2026-12-29")]), ["dec28"]);
  });
});
