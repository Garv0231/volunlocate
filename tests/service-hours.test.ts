import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { SERVICE_HOURS, serviceHoursNote } from "@/data/service-hours";
import { LISTINGS } from "@/data/listings";
import { activeFilters, applyFilters, DEFAULT_FILTERS, filtersToQuery, parseFilters } from "@/lib/filters";
import { makeEvent } from "./fixtures/opportunities";

// The "Service hours" filter shows only listings whose organization says, on its own
// page, that it can document volunteer hours. Absence never means "no".

const NOW = new Date("2026-11-28T12:00:00Z");
const matches = (e: (typeof SERVICE_HOURS)[number]) =>
  LISTINGS.filter((o) => ("id" in e.match ? o.id === e.match.id : o.organizer === e.match.organizer && e.match.title.test(o.title)));

describe("service hours", () => {
  test("every claim names its source, and matches listings whose own verified text says the same", () => {
    for (const e of SERVICE_HOURS) {
      assert.equal(new URL(e.source).protocol, "https:", e.note);
      assert.match(e.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(e.note.trim().length > 20);
      const hits = matches(e);
      assert.ok(hits.length > 0, `${e.note}: matches a listing`);
      for (const o of hits) {
        const text = [o.description, o.summary, o.signup.note ?? ""].join(" ");
        assert.match(text, /service hours|volunteer hours|proof of your hours|signed letter/i, `${o.id}'s own text supports the claim`);
      }
    }
  });

  test("listings without a statement get no note", () => {
    assert.equal(serviceHoursNote(makeEvent({ id: "x", organizer: "Trail Friends", title: "Creek Cleanup" })), null);
    assert.equal(serviceHoursNote(makeEvent({ organizer: "Trail Friends", title: "Community Action Crew Cleanup" })), null, "the series match is per organizer");
  });

  test("the filter round-trips in the URL and shows only documented listings", () => {
    assert.equal(DEFAULT_FILTERS.hours, false);
    const f = parseFilters(new URLSearchParams("hours=1"));
    assert.equal(f.hours, true);
    assert.equal(filtersToQuery(f), "hours=1");
    assert.equal(parseFilters(new URLSearchParams("hours=yes")).hours, false);
    const all = applyFilters(LISTINGS, { ...DEFAULT_FILTERS, radius: null }, null, NOW);
    const documented = applyFilters(LISTINGS, { ...DEFAULT_FILTERS, radius: null, hours: true }, null, NOW);
    assert.ok(documented.length > 0 && documented.length < all.length);
    assert.ok(documented.every((r) => serviceHoursNote(r.event) !== null));
    const chip = activeFilters(f).find((c) => c.key === "hours");
    assert.equal(chip?.label, "Documents service hours");
  });
});
