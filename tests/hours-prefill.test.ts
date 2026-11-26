import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { HOUR_LIMITS, validateEntryInput } from "@/lib/hours";
import { canLogHours, hoursPrefill, logHoursHref } from "@/lib/hours-prefill";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// The "Log hours" shortcut: a saved opportunity opens the hour tracker with the
// organization, activity and date filled in. Hours are never filled in.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("log hours shortcut", () => {
  const event = makeEvent({ id: "creek cleanup/1", startsAt: "2026-10-24T13:00:00.000Z", endsAt: "2026-10-24T15:00:00.000Z" });
  const before = new Date("2026-10-20T12:00:00Z");
  const after = new Date("2026-10-26T12:00:00Z");

  test("the link carries only the listing's ID, encoded", () => {
    assert.equal(logHoursHref("creek cleanup/1"), "/hours?log=creek%20cleanup%2F1");
  });

  test("hours can be logged for ongoing roles, and for events once they've started", () => {
    assert.equal(canLogHours(makeOngoing(), before), true);
    assert.equal(canLogHours(event, before), false, "not before the event");
    assert.equal(canLogHours(event, new Date("2026-10-24T13:30:00Z")), true, "during it");
    assert.equal(canLogHours(event, after), true);
  });

  test("organization, activity and the event's own date are filled in; hours are left blank", () => {
    const p = hoursPrefill(event, after, "2026-10-26");
    assert.deepEqual(p, { organization: "Trail Friends", activity: "Creek Cleanup", date: "2026-10-24" });
    assert.ok(!("hours" in p) && !("notes" in p));
    // An ongoing role, or an event that hasn't started, uses today.
    assert.equal(hoursPrefill(makeOngoing(), after, "2026-10-26").date, "2026-10-26");
    assert.equal(hoursPrefill(event, before, "2026-10-20").date, "2026-10-20");
  });

  test("the date is the event's day in its own time zone, never in the future", () => {
    // 11:30 PM Eastern on Oct 24 is already Oct 25 in UTC.
    const late = makeEvent({ startsAt: "2026-10-25T03:30:00.000Z", endsAt: "2026-10-25T04:30:00.000Z" });
    assert.equal(hoursPrefill(late, after, "2026-10-26").date, "2026-10-24");
    assert.equal(hoursPrefill(late, new Date("2026-10-25T03:45:00Z"), "2026-10-24").date, "2026-10-24");
  });

  test("filled-in values always fit the form's limits, and pass validation once hours are added", () => {
    const long = makeOngoing({ organizer: "O".repeat(500), title: "T".repeat(500) });
    const p = hoursPrefill(long, after, "2026-10-26");
    assert.equal(p.organization.length, HOUR_LIMITS.organization);
    assert.equal(p.activity.length, HOUR_LIMITS.activity);
    const result = validateEntryInput({ ...hoursPrefill(event, after, "2026-10-26"), hours: "2", notes: "" }, "2026-10-26");
    assert.equal(result.ok, true, JSON.stringify(result));
  });

  test("it's wired into the saved page, event pages and the hour tracker", () => {
    assert.match(read("src/components/saved-events.tsx"), /canLogHours\(event, now\) && \(\s*<Link href=\{logHoursHref\(event\.id\)\}/);
    assert.match(read("src/components/event-detail.tsx"), /canLog=\{canLogHours\(event, now\)\}/);
    const tracker = read("src/components/hour-tracker.tsx");
    assert.match(tracker, /searchParams\.get\("log"\)/);
    assert.match(tracker, /formKey === 0 && !editing \? hoursPrefill/, "only the first new-entry form, never an edit");
    assert.match(read("src/app/hours/page.tsx"), /<Suspense fallback=\{<TrackerSkeleton \/>\}>\s*<HourTracker \/>/);
  });
});
