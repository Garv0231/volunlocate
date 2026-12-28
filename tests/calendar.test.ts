import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { LISTINGS } from "@/data/listings";
import { calendarEntry, CALENDAR_TIME_ZONE, canAddToCalendar, googleCalendarUrl, icsFile, icsPath } from "@/lib/calendar";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

const STAMP = new Date("2026-10-20T12:00:00.000Z");
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const field = (ics: string, name: string) => unfold(ics).split("\r\n").find((l) => l.startsWith(name));

describe("add to calendar", () => {
  test("a timed event is in Eastern Time, in both formats", () => {
    const entry = calendarEntry(makeEvent())!;
    const google = new URL(googleCalendarUrl(entry)).searchParams;
    assert.equal(google.get("dates"), "20261024T090000/20261024T110000");
    assert.equal(google.get("ctz"), "America/New_York");
    const ics = icsFile(entry, STAMP);
    assert.equal(field(ics, "DTSTART;"), "DTSTART;TZID=America/New_York:20261024T090000");
    assert.equal(field(ics, "DTEND;"), "DTEND;TZID=America/New_York:20261024T110000");
    assert.equal(field(ics, "DTSTAMP"), "DTSTAMP:20261020T120000Z");
  });

  test("winter events use standard time", () => {
    const entry = calendarEntry(makeEvent({ startsAt: "2027-01-09T14:00:00.000Z", endsAt: null }))!;
    assert.deepEqual([entry.start, entry.end], ["20270109T090000", null]);
    assert.ok(!icsFile(entry, STAMP).includes("\r\nDTEND"), "no end is made up");
  });

  test("without an announced time it's an all-day event, ending the day after its last day", () => {
    const oneDay = calendarEntry(makeEvent({ timeConfirmed: false, startsAt: "2027-03-20T04:00:00.000Z", endsAt: "2027-03-21T03:59:00.000Z" }))!;
    assert.deepEqual([oneDay.allDay, oneDay.start, oneDay.end], [true, "20270320", "20270321"]);
    assert.match(oneDay.description, /time hasn't been announced/);
    const ics = icsFile(oneDay, STAMP);
    assert.equal(field(ics, "DTSTART;"), "DTSTART;VALUE=DATE:20270320");
    assert.equal(field(ics, "DTEND;"), "DTEND;VALUE=DATE:20270321");
  });

  test("an ongoing role has no entry until a day is picked, and says the day isn't the organizer's", () => {
    const role = makeOngoing();
    assert.equal(calendarEntry(role), null);
    const entry = calendarEntry(role, "2026-12-31")!;
    assert.deepEqual([entry.allDay, entry.start, entry.end], [true, "20261231", "20270101"]);
    assert.match(entry.description, /Schedule: Weekly shifts/);
    assert.match(entry.description, /You picked this day/);
    assert.equal(icsPath(role, "2026-12-31"), "/events/o1/calendar.ics?day=2026-12-31");
    assert.equal(icsPath(makeEvent(), "2026-12-31"), "/events/e1/calendar.ics");
  });

  test("the sign-up link is in the description, and an unannounced site is never presented as a place", () => {
    const entry = calendarEntry(makeEvent({ locationPrecision: "undisclosed", city: "Usually inside I-285", locationNote: "Sent a week before." }))!;
    assert.match(entry.description, /^Sign up: https:\/\/www\.treesatlanta\.org\/get-involved\/events\/x\n/);
    assert.equal(entry.location, "Location shared after sign-up (Usually inside I-285)");
  });

  test("special characters are escaped and long lines are folded at 75 bytes", () => {
    const ics = icsFile(calendarEntry(makeEvent({ title: "Clean; sort, pack \\ go – " + "é".repeat(80) }))!, STAMP);
    for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
    assert.ok(unfold(ics).includes("SUMMARY:Clean\\; sort\\, pack \\\\ go – é"));
    assert.ok(!/[^\r]\n/.test(ics), "every line ends with CRLF");
  });

  test("not offered for cancelled or finished events", () => {
    assert.equal(canAddToCalendar(makeEvent(), STAMP), true);
    assert.equal(canAddToCalendar(makeEvent(), new Date("2026-11-01T00:00:00Z")), false);
    assert.equal(canAddToCalendar(makeOngoing({ isCancelled: true }), STAMP), false);
  });

  test("every listing on the site makes a complete entry", () => {
    for (const o of LISTINGS) {
      assert.equal(o.timeZone, CALENDAR_TIME_ZONE, o.id);
      const entry = calendarEntry(o, "2027-01-15")!;
      assert.ok(entry.title && entry.location && entry.description.includes(o.signup.url), o.id);
      assert.ok(googleCalendarUrl(entry).length < 2000, `${o.id}: link is too long`);
    }
  });
});
