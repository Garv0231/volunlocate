import assert from "node:assert/strict";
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
} from "@/lib/filters";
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
    query: "  trees ",
    categories: ["environment", "community"],
    sort: "nearest",
  };

  test("one chip per active filter, matching the filter count; sorting and the ZIP aren't chips", () => {
    assert.deepEqual(
      activeFilters(ALL).map((a) => a.label),
      ["“trees”", "Within 25 mi", "Dated events", "Next 30 days", "Age 14", "Environment", "Community"],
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
