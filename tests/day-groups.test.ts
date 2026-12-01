import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { dayHeading, groupByDay } from "@/lib/day-groups";
import { applyFilters, DEFAULT_FILTERS } from "@/lib/filters";
import type { Opportunity } from "@/lib/types";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// Day headings on the results (the "Night Map" redesign, 2026-12-01): they mark
// where one day ends and the next begins, and never change the order.

const TZ = "America/New_York";
// Tuesday, October 20, 2026, 8 AM Eastern.
const NOW = new Date("2026-10-20T12:00:00Z");
const at = (id: string, startsAt: string, endsAt = startsAt) => makeEvent({ id, startsAt, endsAt });

describe("day headings", () => {
  test("close days read relative to today; later ones name the date", () => {
    assert.equal(dayHeading("2026-10-20", "2026-10-20").title, "Today");
    assert.equal(dayHeading("2026-10-21", "2026-10-20").title, "Tomorrow");
    assert.equal(dayHeading("2026-10-24", "2026-10-20").title, "This Saturday");
    assert.equal(dayHeading("2026-10-26", "2026-10-20").title, "This Monday", "six days out is still this week");
    assert.equal(dayHeading("2026-10-27", "2026-10-20").title, "Tuesday, October 27", "a week out names the date");
    assert.deepEqual(
      { ...dayHeading("2026-12-12", "2026-10-20") },
      { title: "Saturday, December 12", weekday: "Sat", day: "12", month: "Dec" },
    );
  });

  test("consecutive events on the same day share a heading, in the order given", () => {
    const items = [
      at("a", "2026-10-24T13:00:00.000Z"),
      at("b", "2026-10-24T18:00:00.000Z"),
      at("c", "2026-10-25T13:00:00.000Z"),
    ];
    const groups = groupByDay(items, (e) => e, NOW, TZ);
    assert.deepEqual(
      groups.map((g) => [g.key, g.items.map((e) => e.id)]),
      [
        ["2026-10-24", ["a", "b"]],
        ["2026-10-25", ["c"]],
      ],
    );
  });

  test("days follow the event's own time zone (a 9 PM Eastern start stays on its day)", () => {
    const late = at("late", "2026-10-25T01:00:00.000Z"); // Sat Oct 24, 9 PM Eastern
    assert.equal(groupByDay([late], (e) => e, NOW, TZ)[0].key, "2026-10-24");
  });

  test("an event already under way is listed under today", () => {
    const multiDay = at("camp", "2026-10-18T13:00:00.000Z", "2026-10-23T20:00:00.000Z");
    const [group] = groupByDay([multiDay], (e) => e, NOW, TZ);
    assert.equal(group.kind === "day" && group.heading.title, "Today");
  });

  test("ongoing roles come last, under one heading", () => {
    const items: Opportunity[] = [at("a", "2026-10-24T13:00:00.000Z"), makeOngoing({ id: "o1" }), makeOngoing({ id: "o2" })];
    const groups = groupByDay(items, (e) => e, NOW, TZ);
    assert.deepEqual(groups.map((g) => g.kind), ["day", "ongoing"]);
    assert.deepEqual(groups[1].items.map((e) => e.id), ["o1", "o2"]);
  });

  test("grouping the filtered results keeps every result, in the same order", () => {
    const events = [
      makeOngoing({ id: "o1" }),
      at("later", "2026-11-07T13:00:00.000Z"),
      at("sooner", "2026-10-24T13:00:00.000Z"),
      at("sooner-2", "2026-10-24T15:00:00.000Z"),
    ];
    const results = applyFilters(events, DEFAULT_FILTERS, null, NOW);
    const flattened = groupByDay(results, (r) => r.event, NOW, TZ).flatMap((g) => g.items);
    assert.deepEqual(flattened, results);
  });
});
