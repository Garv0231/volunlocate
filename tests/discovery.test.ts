import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOG } from "@/data/catalog";
import { COLLECTED, COLLECTED_ENTRIES } from "@/data/collected";
import { IGNORED } from "@/data/discovery-ignore";
import { type Area, type DiscoverySource, REGION_CENTER, ROLE_WATCHES, SOURCES, TREES_ATLANTA_AREAS, TREES_ATLANTA_PLACES } from "@/data/discovery-sources";
import { distanceMiles } from "@/lib/geo";
import { LISTINGS } from "@/data/listings";
import { manualAvailabilityReason } from "@/data/source-checks";
import { catalogProblems } from "@/lib/catalog-rules";
import { readAges } from "@/lib/discovery/ages";
import { parseDateLine, parseTimeRange, resolveDate } from "@/lib/discovery/dates";
import { extractJsonLdEvents } from "@/lib/discovery/extract/jsonld";
import { extractEventPageText } from "@/lib/discovery/extract/event-page";
import { extractMecEventPage } from "@/lib/discovery/extract/mec";
import { extractTreesAtlantaCalendar } from "@/lib/discovery/extract/trees-atlanta";
import { extractWixEvents } from "@/lib/discovery/extract/wix";
import { comparableListing, findDuplicate, SAME_TITLE, titleSimilarity } from "@/lib/discovery/matching";
import { findArea, findPlace } from "@/lib/discovery/validate";
import { locationSummary } from "@/lib/display";
import { type DiscoveryInput, runDiscovery } from "@/lib/discovery/pipeline";
import { buildDiscoveryReport, discoveryCommitMessage, plain, summarize } from "@/lib/discovery/report";
import type { CollectedFile, Decision, DiscoveryState } from "@/lib/discovery/types";
import { availabilityView } from "@/lib/availability";
import { failed, jsonLdPage, mecEventPage, pages, RIVERKEEPER_ATLANTA_CLEANUP, riverkeeperEventPage, treesAtlantaCalendar, wixEvent, wixEventsPage } from "./fixtures/discovery-pages";
import { makeEvent } from "./fixtures/opportunities";
import { RETIRED } from "./fixtures/retired-listings";

// Automatic discovery, tested with saved-style pages instead of the live sites.
// The point of every test: discovery may add coverage, but never at the cost of
// accuracy. When in doubt it proposes nothing and says why.

const TZ = "America/New_York";
const NOW = new Date("2026-11-10T15:00:00Z"); // Tuesday, 10 AM Eastern
const EMPTY: CollectedFile = { listings: [] };
const NO_STATE: DiscoveryState = { sources: {} };

const source = (id: string) => SOURCES.find((s) => s.id === id)!;
const TREES = source("trees-atlanta-calendar");
const NATURE = source("chattahoochee-nature-center-events");
const KFCB = source("keep-forsyth-county-beautiful-events");
const RIVER = source("chattahoochee-riverkeeper-cleanups");
const TREES_URL = TREES.url;

async function run(input: Partial<DiscoveryInput> & Pick<DiscoveryInput, "getter">) {
  return runDiscovery({ sources: [TREES], watches: [], ignore: IGNORED, curated: [], collected: EMPTY, state: NO_STATE, now: NOW, timeZone: TZ, ...input });
}
const decisions = (result: Awaited<ReturnType<typeof run>>, kind: Decision["kind"]) =>
  result.runs.flatMap((r) => r.judged).filter((j) => j.decision.kind === kind);
const only = <K extends Decision["kind"]>(result: Awaited<ReturnType<typeof run>>, kind: K) => {
  const found = decisions(result, kind);
  assert.equal(found.length, 1, `expected exactly one "${kind}", got ${found.length}: ${JSON.stringify(result.runs.flatMap((r) => r.judged.map((j) => [j.candidate.title, j.decision.kind])))}`);
  return found[0] as { candidate: (typeof found)[0]["candidate"]; decision: Extract<Decision, { kind: K }> };
};

const PLANTING = { slug: "tree-planting-in-grant-park-a0V001", title: "Tree Planting in Grant Park", when: "Sat Nov 21", time: "9am-12pm", area: "Grant Park" };

describe("reading dates and times", () => {
  test("a date without a year takes the year that matches its weekday", () => {
    assert.equal(resolveDate(10, 21, 6, NOW, TZ), "2026-11-21"); // Sat Nov 21
    assert.equal(resolveDate(1, 20, 6, NOW, TZ), "2027-02-20"); // Sat Feb 20 is next year
    assert.equal(resolveDate(0, 18, 1, NOW, TZ), "2027-01-18"); // Mon Jan 18
  });

  test("a date that doesn't fall on the stated weekday is refused, not guessed", () => {
    assert.equal(resolveDate(10, 21, 5, NOW, TZ), null); // Nov 21, 2026 isn't a Friday
    assert.equal(resolveDate(1, 30, null, NOW, TZ), null); // February 30
  });

  test("without a weekday, a date that has passed means next year", () => {
    assert.equal(resolveDate(0, 5, null, NOW, TZ), "2027-01-05");
    assert.equal(resolveDate(10, 21, null, NOW, TZ), "2026-11-21");
  });

  test("time ranges as the sites write them", () => {
    assert.deepEqual(parseTimeRange("9am-12pm"), ["09:00", "12:00"]);
    assert.deepEqual(parseTimeRange("8:30AM-12PM"), ["08:30", "12:00"]);
    assert.deepEqual(parseTimeRange("12:30pm-2:30pm"), ["12:30", "14:30"]);
    assert.deepEqual(parseTimeRange("10 – 11:15AM"), ["10:00", "11:15"]);
    assert.deepEqual(parseTimeRange("9am-11:30am"), ["09:00", "11:30"]);
    assert.deepEqual(parseTimeRange("11 - 1pm"), ["11:00", "13:00"], "11 must be AM for the range to make sense");
    for (const bad of ["9-5", "12pm-9am", "all day", "9am", "25pm-26pm"]) assert.equal(parseTimeRange(bad), null, bad);
  });

  test("a line of dates is read whole, or not at all", () => {
    assert.deepEqual(parseDateLine("Saturday, November 14, December 12, and February 20 | 8:30AM-12PM", NOW, TZ), {
      dates: ["2026-11-14", "2026-12-12", "2027-02-20"],
      time: ["08:30", "12:00"],
    });
    assert.deepEqual(parseDateLine("Monday, January 18 | 8:30AM-12PM", NOW, TZ), { dates: ["2027-01-18"], time: ["08:30", "12:00"] });
    assert.deepEqual(parseDateLine("Saturdays, December 5 and 12", NOW, TZ), { dates: ["2026-12-05", "2026-12-12"], time: null });
    // December 13 is a Sunday: one wrong date spoils the line.
    assert.equal(parseDateLine("Saturday, December 12 and December 13 | 9AM-11AM", NOW, TZ), null);
    assert.equal(parseDateLine("Saturday, December 12, 2031 | 9AM-11AM", NOW, TZ), null, "an unexpected year isn't skipped over");
    assert.equal(parseDateLine("Join us for a morning outside", NOW, TZ), null);
  });
});

describe("reading age rules", () => {
  test("clear wording is read, with the sentence kept as evidence", () => {
    const a = readAges("This workday is for ages 13+. Volunteers younger than 16 must participate with adult supervision.");
    assert.deepEqual([a.minAge, a.guardianRequiredUnder], [13, 16]);
    assert.match(a.evidence ?? "", /ages 13\+/);
    const b = readAges("Ages 12+ | Any volunteer under the age of 16 must be accompanied by an adult.");
    assert.deepEqual([b.minAge, b.guardianRequiredUnder], [12, 16]);
    assert.equal(readAges("Volunteers must be at least 14 years old.").minAge, 14);
    assert.equal(readAges("All ages are welcome, though children must be accompanied by an adult.").minAge, 0);
  });

  test("anything unclear or implausible leaves the age empty", () => {
    for (const text of [
      "A monthly event that gives high school students the opportunity for service hours.",
      "Celebrating 25 years of service! Join 40 and older alumni for the reunion.",
      "For ages 99+ only.",
      "Bring gloves. There is a limit of 25 people per event.",
    ]) {
      const a = readAges(text);
      assert.deepEqual([a.minAge, a.guardianRequiredUnder, a.evidence], [text.includes("40 and older") ? null : null, null, null], text);
    }
  });

  test("rules that contradict each other aren't trusted", () => {
    const a = readAges("Ages 16+. Volunteers under 14 must be accompanied by an adult.");
    assert.deepEqual([a.minAge, a.guardianRequiredUnder], [null, null]);
  });
});

describe("duplicate detection", () => {
  const listed = makeEvent({ id: "listed", title: "Tree Planting in Candler Park", organizer: "Trees Atlanta", startsAt: "2026-11-21T14:00:00.000Z", endsAt: "2026-11-21T17:00:00.000Z" });
  const others = [comparableListing({ ...listed, signup: { ...listed.signup, url: "https://www.treesatlanta.org/get-involved/events/candler-a0V1" }, sourceUrl: "https://www.treesatlanta.org/get-involved/events/candler-a0V1" })];
  const candidate = (over: Partial<ReturnType<typeof comparableListing>>) => ({ ...others[0], id: "candidate", pages: ["https://www.treesatlanta.org/get-involved/events/other-a0V2"], ...over });

  test("titles are compared by their meaningful words", () => {
    assert.equal(titleSimilarity("Forest Restoration in Legacy Park", "Forest Restoration at Legacy Park!"), 1);
    assert.equal(titleSimilarity("Community Action Crew- Litter Clean Up", "Community Action Crew: Litter Clean-Up"), 1);
    assert.equal(titleSimilarity("River Cleanup", "River Clean-Up"), 1);
    assert.ok(titleSimilarity("PLANTLANTA: Tree Planting in Candler Park", "Tree Planting in Candler Park") >= SAME_TITLE);
    assert.ok(titleSimilarity("Tree Planting in Candler Park", "Project Ambassador in Candler Park") < SAME_TITLE);
    // Two parks on the same morning share most of their words and must still be different.
    assert.ok(titleSimilarity("Tree Planting in Candler Park", "Tree Planting in Grant Park") < SAME_TITLE);
    assert.ok(titleSimilarity("Forest Restoration in Legacy Park", "Forest Restoration in Lake Claire Park") < SAME_TITLE);
    assert.ok(titleSimilarity("Atlanta Cleanup", "Columbus Cleanup") < SAME_TITLE);
    assert.equal(titleSimilarity("", "Tree Planting"), 0);
  });

  test("the same page on the same date is the same event, even under another title", () => {
    const same = findDuplicate(candidate({ pages: others[0].pages }), others);
    assert.deepEqual([same?.ofId, same?.renamed], ["listed", false]);
    const renamed = findDuplicate(candidate({ pages: others[0].pages, title: "PLANTLANTA: Candler Park Tree Planting Day" }), others);
    assert.deepEqual([renamed?.ofId, renamed?.renamed], ["listed", true]);
  });

  test("a slightly different title from the same organizer on the same morning is the same event", () => {
    const match = findDuplicate(candidate({ title: "Tree Planting at Candler Park" }), others);
    assert.equal(match?.ofId, "listed");
    assert.match(match?.how ?? "", /same organizer and date/);
  });

  test("genuinely different opportunities are never merged", () => {
    // Another project in the same park that morning.
    assert.equal(findDuplicate(candidate({ title: "Project Ambassador in Candler Park" }), others), null);
    // The same project a week later (a series).
    assert.equal(findDuplicate(candidate({ startsAt: "2026-11-28T14:00:00.000Z" }), others), null);
    // The same project twice in one day.
    assert.equal(findDuplicate(candidate({ startsAt: "2026-11-21T18:30:00.000Z" }), others), null);
    // The same title from a different organization.
    assert.equal(findDuplicate(candidate({ organizer: "Park Pride" }), others), null);
    // The same kind of project in another park at the same time.
    assert.equal(findDuplicate(candidate({ title: "Tree Planting in Grant Park" }), others), null);
  });

  test("a page many listings share (one sign-up calendar) identifies none of them", () => {
    const calendar = "https://mealsbygrace.org/Calendar.aspx";
    const shared = [{ ...others[0], pages: [calendar], title: "Sunday Home-Delivery Teams" }];
    assert.equal(findDuplicate(candidate({ pages: [calendar], title: "Client Choice Pantry" }), shared, new Set([calendar])), null);
  });
});

describe("extractors read real page shapes", () => {
  test("Trees Atlanta calendar: title, date with inferred year, time, place, image and the next page", () => {
    const html = treesAtlantaCalendar([PLANTING, { ...PLANTING, slug: "tour-a0V9", title: "Tree Tour: Mary Scott Nature Park", category: "education" }], 2);
    const result = extractTreesAtlantaCalendar(html, TREES_URL, "trees", TZ, NOW);
    assert.ok(result.recognized);
    assert.deepEqual(result.next, ["https://www.treesatlanta.org/get-involved/events?epage=2&render=pagination"]);
    const [c, tour] = result.candidates;
    assert.equal(c.title, "Tree Planting in Grant Park");
    assert.deepEqual([c.startsAt, c.endsAt, c.timeConfirmed], ["2026-11-21T14:00:00.000Z", "2026-11-21T17:00:00.000Z", true]);
    assert.deepEqual([c.location.name, c.location.city, c.location.lat], ["Grant Park", "Grant Park", null]);
    assert.equal(c.url, "https://www.treesatlanta.org/get-involved/events/tree-planting-in-grant-park-a0V001");
    assert.match(c.imageUrl ?? "", /^https:\/\/e1\.nmcdn\.io\/treesatl\//);
    assert.equal(c.registration.signal, "unknown", "open spots aren't on this page, so nothing is claimed");
    assert.match(tour.text, /Categories: education/);
  });

  test("Trees Atlanta calendar: a changed page is reported, an empty calendar isn't an error", () => {
    const changed = extractTreesAtlantaCalendar("<html><body><h1>Events</h1><div class='new-layout'></div></body></html>", TREES_URL, "trees", TZ, NOW);
    assert.equal(changed.recognized, false);
    assert.ok(extractTreesAtlantaCalendar(treesAtlantaCalendar([]), TREES_URL, "trees", TZ, NOW).recognized);
  });

  test("schema.org events: times, date-only events, sold out, cancelled, and a plugin's wrong offset", () => {
    const html = jsonLdPage(
      [
        { name: "Creek Cleanup", startDate: "2026-12-19T09:00:00-05:00", endDate: "2026-12-19T12:00:00-05:00", url: "https://chattahoochee.org/event/creek-cleanup/", location: { "@type": "Place", name: "Big Creek Park", address: { streetAddress: "1600 Old Alabama Rd", addressLocality: "Roswell", postalCode: "30076" }, geo: { latitude: 34.0347, longitude: -84.3103 } } },
        { name: "Exhibit", startDate: "2026-11-13", endDate: "2026-11-30", url: "/events/exhibit/" },
        { name: "Sold Out Cleanup", startDate: "2026-12-05T09:00:00-05:00", url: "/event/sold-out/", offers: { availability: "https://schema.org/SoldOut" } },
        { name: "Called Off", startDate: "2026-12-06T09:00:00-05:00", url: "/event/off/", eventStatus: "https://schema.org/EventCancelled" },
        // As on the real site: an 8:30 AM workday published as 03:30-05:00.
        { name: "Habitat Restoration", startDate: "2026-11-14T03:30:00-05:00", endDate: "2026-11-14T07:00:00-05:00", url: "https://chattnaturecenter.org/events/habitat-restoration/?occurrence=2026-11-14&time=1794645000", offers: { availability: "https://schema.org/InStock" } },
      ],
      "/events/page/2/",
    );
    const result = extractJsonLdEvents(html, "https://chattahoochee.org/events/", "river", TZ);
    assert.ok(result.recognized);
    assert.deepEqual(result.next, ["https://chattahoochee.org/events/page/2/"]);
    const [cleanup, exhibit, soldOut, cancelled, habitat] = result.candidates;
    assert.deepEqual([cleanup.startsAt, cleanup.timeConfirmed], ["2026-12-19T14:00:00.000Z", true]);
    assert.deepEqual([cleanup.location.address, cleanup.location.city, cleanup.location.zip, cleanup.location.lat, cleanup.location.from], ["1600 Old Alabama Rd", "Roswell", "30076", 34.0347, "source"]);
    assert.deepEqual([exhibit.timeConfirmed, exhibit.startsAt], [false, "2026-11-13T05:00:00.000Z"]);
    assert.equal(soldOut.registration.signal, "full");
    assert.equal(cancelled.cancelled, true);
    assert.equal(habitat.registration.signal, "unknown", "InStock is a plugin default, not proof of open sign-up");
    // The wrong offset is read as written here; validation is what stops a 3:30 AM start.
    assert.deepEqual([habitat.startsAt, habitat.timeConfirmed], ["2026-11-14T08:30:00.000Z", true]);
    assert.match(habitat.key, /habitat-restoration#2026-11-14$/);
    assert.equal(extractJsonLdEvents("<html><body>No data</body></html>", "https://x.org/", "x", TZ).recognized, false);
  });

  test("Wix events: structured date, address and coordinates; registration numbers are never read", () => {
    const origin = "https://www.keepforsythcountybeautiful.org";
    const html = wixEventsPage(origin, [wixEvent("community-action-crew-litter-clean-up-13", "Community Action Crew- Litter Clean Up", "2026-11-23T16:00:00.000Z", "2026-11-23T18:00:00.000Z")]);
    const result = extractWixEvents(html, KFCB.url, "kfcb");
    assert.ok(result.recognized);
    const [c] = result.candidates;
    assert.equal(c.url, `${origin}/events/community-action-crew-litter-clean-up-13`);
    assert.deepEqual([c.startsAt, c.endsAt], ["2026-11-23T16:00:00.000Z", "2026-11-23T18:00:00.000Z"]);
    assert.deepEqual([c.location.address, c.location.zip, c.location.lat, c.location.precision], ["585 Peachtree Pkwy, Cumming, GA 30041", "30041", 34.1483179, "address"]);
    assert.equal(c.registration.signal, "unknown");
    assert.equal(c.minAge, null, "the source states no age");
    assert.equal(extractWixEvents("<html></html>", KFCB.url, "kfcb").recognized, false);
  });

  test("Wix events: links to each event's own page at /event-details/, never to one whose slug only starts the same (2026-12-21)", () => {
    const origin = "https://www.keepforsythcountybeautiful.org";
    const slug = "community-action-crew-litter-clean-up";
    const event = (s: string, start: string, end: string) => wixEvent(s, "Community Action Crew- Litter Clean Up", start, end);
    const first = event(slug, "2026-11-23T16:00:00.000Z", "2026-11-23T18:00:00.000Z");
    const second = event(`${slug}-2`, "2027-01-23T18:00:00.000Z", "2027-01-23T20:00:00.000Z");
    const page = wixEventsPage(origin, [first, second]).replaceAll(`${origin}/events/`, `${origin}/event-details/`);
    const urls = (html: string) => extractWixEvents(html, KFCB.url, "kfcb").candidates.map((c) => c.url);
    assert.deepEqual(urls(page), [`${origin}/event-details/${slug}`, `${origin}/event-details/${slug}-2`]);
    // Only the second event is linked: the first gets no link of its own.
    assert.deepEqual(urls(page.replace(`<a href="${origin}/event-details/${slug}">MORE INFO</a>`, "")), [KFCB.url, `${origin}/event-details/${slug}-2`]);
  });

  test("an event's own page: one candidate per upcoming date, cross-checked against its calendar link", () => {
    const page = mecEventPage({
      title: "Habitat Restoration",
      lines: [
        "Saturday, November 7, November 14, December 12, and February 20 | 8:30AM-12PM",
        "Monday, January 18 | 8:30AM-12PM",
        "This workday is for ages 13+. Volunteers younger than 16 must participate with adult supervision.",
        "Email the Volunteer Specialist to sign up.",
      ],
      calendarDates: "20261114T133000Z/20261114T170000Z",
    });
    const result = extractMecEventPage(page, "https://chattnaturecenter.org/events/habitat-restoration/", "cnc", TZ, NOW);
    assert.ok(result.recognized);
    assert.deepEqual(result.candidates.map((c) => c.startsAt), ["2026-11-14T13:30:00.000Z", "2026-12-12T13:30:00.000Z", "2027-02-20T13:30:00.000Z", "2027-01-18T13:30:00.000Z"]);
    assert.ok(result.candidates.every((c) => c.minAge === 13 && c.guardianRequiredUnder === 16 && c.conflicts.length === 0));
    assert.equal(new Set(result.candidates.map((c) => c.key)).size, 4, "each date is its own candidate");
    assert.equal(result.candidates[0].signupUrl, null, "the page links no sign-up form");

    const mismatch = extractMecEventPage(
      mecEventPage({ title: "Habitat Restoration", lines: ["Saturday, November 14 | 8:30AM-12PM"], calendarDates: "20261114T150000Z/20261114T170000Z" }),
      "https://chattnaturecenter.org/events/habitat-restoration/",
      "cnc",
      TZ,
      NOW,
    );
    assert.equal(mismatch.candidates[0].timeConfirmed, false);
    assert.match(mismatch.candidates[0].conflicts[0], /page says 08:30 but its calendar link says 10:00/);

    const unreadable = extractMecEventPage(mecEventPage({ title: "Workday", lines: ["Saturday, Novembuary 14th-ish | morning"] }), "https://chattnaturecenter.org/events/workday/", "cnc", TZ, NOW);
    assert.equal(unreadable.candidates.length, 0);
  });
});

describe("discovery run: what gets proposed", () => {
  test("a valid new event is proposed as a complete listing, with sign-up never marked open", async () => {
    const result = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([PLANTING]) }) });
    const { decision } = only(result, "proposed");
    const l = decision.listing;
    assert.equal(l.id, "trees-atlanta-tree-planting-in-grant-park-2026-11-21");
    assert.equal(l.collectionMethod, "collected");
    assert.deepEqual([l.organizer, l.venueName, l.city, l.lat, l.locationPrecision], ["Trees Atlanta", "Grant Park", "Atlanta", 33.73586, "place"]);
    assert.deepEqual([l.availability.status, l.availability.checkedAt], ["unverified", null]);
    assert.equal(availabilityView(l, NOW).label, "Openings not confirmed");
    assert.deepEqual([l.minAge, l.guardianRequiredUnder], [null, 16], "the organization's policy, not a guess");
    assert.equal(l.signup.url, "https://www.treesatlanta.org/get-involved/events/tree-planting-in-grant-park-a0V001");
    assert.equal(l.lastVerifiedAt, "2026-11-10");
    assert.deepEqual(catalogProblems([l]), [], "it passes every rule the curated catalog must");
    assert.equal(result.collected.listings.length, 1);
    assert.deepEqual(result.collected.listings[0].discovery, { sourceId: TREES.id, key: l.sourceUrl, firstSeen: "2026-11-10" });
    assert.equal(decision.fields["registration status"], "unverified");
  });

  test("an event that has already ended is rejected", async () => {
    const result = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, when: "Sat Nov 07" }]) }) });
    assert.equal(only(result, "rejected").decision.issues[0].code, "ended");
    assert.equal(result.collected.listings.length, 0);
  });

  test("an event with no sign-up link goes to review, unless the event page is where you sign up", async () => {
    const origin = "https://www.keepforsythcountybeautiful.org";
    const event = wixEvent("community-action-crew-litter-clean-up-13", "Community Action Crew- Litter Clean Up", "2026-11-23T16:00:00.000Z", "2026-11-23T18:00:00.000Z");
    // The page doesn't link the event, so there's no event page to send students to.
    const noLink = wixEventsPage(origin, [event]).replace(/<a href="[^"]+">MORE INFO<\/a>/, "");
    const strict: DiscoverySource = { ...KFCB, signupOnEventPage: false };
    const result = await run({ sources: [strict], getter: pages({ [KFCB.url]: noLink }) });
    assert.equal(only(result, "review").decision.issues[0].code, "no-signup-link");
    assert.equal(result.collected.listings.length, 0);

    const linked = await run({ sources: [KFCB], getter: pages({ [KFCB.url]: wixEventsPage(origin, [event]) }) });
    const l = only(linked, "proposed").decision.listing;
    assert.equal(l.signup.url, `${origin}/events/community-action-crew-litter-clean-up-13`);
    assert.equal(l.title, "Community Action Crew Litter Cleanup");
    assert.deepEqual([l.address, l.city, l.zip, l.locationPrecision], ["585 Peachtree Pkwy, Cumming, GA 30041", "Cumming", "30041", "address"]);
  });

  test("missing age requirements stay missing: the listing says so instead of guessing", async () => {
    const origin = "https://www.keepforsythcountybeautiful.org";
    const page = wixEventsPage(origin, [wixEvent("community-action-crew-litter-clean-up-13", "Community Action Crew- Litter Clean Up", "2026-11-23T16:00:00.000Z", "2026-11-23T18:00:00.000Z")]);
    const { decision } = only(await run({ sources: [KFCB], getter: pages({ [KFCB.url]: page }) }), "proposed");
    assert.deepEqual([decision.listing.minAge, decision.listing.guardianRequiredUnder], [null, null]);
    assert.match(decision.listing.ageNote ?? "", /doesn't state an age requirement/);
    assert.equal(decision.fields["age requirements"], "missing");
  });

  test("a full event is listed as full, with the date it was seen", async () => {
    const river: DiscoverySource = {
      ...RIVER,
      mode: "propose",
      listing: () => ({
        summary: "Help clean a creek.",
        description: "A creek cleanup.",
        category: "environment",
        tags: [],
        ageNote: null,
        signup: { label: "Register", site: "Chattahoochee Riverkeeper's site", note: "Register on the event page." },
        availabilityDetail: "Not checked.",
      }),
    };
    const page = jsonLdPage([
      { name: "Big Creek Cleanup", startDate: "2026-12-05T09:00:00-05:00", endDate: "2026-12-05T12:00:00-05:00", url: "https://chattahoochee.org/event/big-creek-cleanup/", offers: { availability: "https://schema.org/SoldOut" }, location: { name: "Big Creek Park", address: "1600 Old Alabama Rd, Roswell, GA", geo: { latitude: 34.0347, longitude: -84.3103 } } },
    ]);
    const l = only(await run({ sources: [river], getter: pages({ [RIVER.url]: page }) }), "proposed").decision.listing;
    assert.deepEqual([l.availability.status, l.availability.checkedAt], ["full", "2026-11-10"]);
    assert.equal(availabilityView(l, NOW).label, "Full");
  });

  test("a repeating role becomes one listing per date, not one merged listing or a pile of duplicates", async () => {
    const listing = jsonLdPage([{ name: "Habitat Restoration", startDate: "2026-11-14T03:30:00-05:00", url: "https://chattnaturecenter.org/events/habitat-restoration/?occurrence=2026-11-14&time=1794645000", organizer: { name: "Volunteer Specialist" } }]);
    const detail = mecEventPage({
      title: "Habitat Restoration",
      lines: ["Saturday, November 14, December 12, and February 20 | 8:30AM-12PM", "Monday, January 18 | 8:30AM-12PM", "This workday is for ages 13+. Volunteers younger than 16 must participate with adult supervision."],
      calendarDates: "20261114T133000Z/20261114T170000Z",
    });
    const getter = pages({ [NATURE.url]: listing, "https://chattnaturecenter.org/events/habitat-restoration": detail });
    const result = await run({ sources: [NATURE], getter });
    const proposed = decisions(result, "proposed").map((j) => (j.decision.kind === "proposed" ? j.decision.listing : null)!);
    assert.deepEqual(
      proposed.map((l) => l.id),
      [
        "chattahoochee-nature-center-habitat-restoration-workday-2026-11-14",
        "chattahoochee-nature-center-habitat-restoration-workday-2026-12-12",
        "chattahoochee-nature-center-habitat-restoration-workday-2027-01-18",
        "chattahoochee-nature-center-habitat-restoration-workday-2027-02-20",
      ],
    );
    assert.ok(proposed.every((l) => l.minAge === 13 && l.guardianRequiredUnder === 16 && l.city === "Roswell" && l.kind === "event" && l.timeConfirmed));
    assert.equal(decisions(result, "duplicate").length, 0);
    // The event page was fetched once, and only because the listing marked it as a volunteer event.
    assert.deepEqual(getter.requested, [NATURE.url, "https://chattnaturecenter.org/events/habitat-restoration"]);
    assert.deepEqual(catalogProblems(proposed), []);
  });

  test("events that aren't volunteer opportunities, or that clash with school hours, are left out", async () => {
    const result = await run({
      getter: pages({
        [TREES_URL]: treesAtlantaCalendar([
          { ...PLANTING, slug: "tour-a0V2", title: "Tree Tour: Grant Park", category: "education" },
          { ...PLANTING, slug: "care-a0V3", title: "Tree Care in Grant Park", when: "Tue Nov 17", time: "8am-11am" },
          { ...PLANTING, slug: "amb-a0V4", title: "Project Ambassador in Grant Park", time: "8:30am-12pm" },
          // As on the real calendar (2026-11-24): a numbered training course, at a park that isn't verified.
          { ...PLANTING, slug: "volunteer-training-pruning-103-in-chosewood-park-a0VUd00000Xnyo1MAB", title: "Volunteer Training: Pruning 103 in Chosewood Park", when: "Sat Dec 12", area: "Chosewood Park" },
        ]),
      }),
    });
    assert.deepEqual(decisions(result, "not-relevant").map((j) => j.candidate.title), ["Tree Care in Grant Park", "Tree Tour: Grant Park"]);
    const ignored = new Map(decisions(result, "ignored").map((j) => [j.candidate.title, j.decision.kind === "ignored" ? j.decision.reason : ""]));
    assert.deepEqual([...ignored.keys()].sort(), ["Project Ambassador in Grant Park", "Volunteer Training: Pruning 103 in Chosewood Park"]);
    assert.match(ignored.get("Project Ambassador in Grant Park")!, /helper role/);
    assert.match(ignored.get("Volunteer Training: Pruning 103 in Chosewood Park")!, /training session/);
    assert.equal(decisions(result, "review").length, 0, "not sent to review for its unverified park");
    assert.equal(result.collected.listings.length, 0);
  });
});

describe("discovery run: what is held back", () => {
  test("a duplicate of a listing already in the catalog is not added", async () => {
    const result = await run({ curated: [...CATALOG, ...RETIRED], getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ slug: "tree-planting-in-grant-park-a0VUd00000Y8znVMAR", title: "Tree Planting in Grant Park", when: "Sat Dec 05", time: "9am-12pm", area: "Grant Park" }]) }) });
    const { decision } = only(result, "duplicate");
    assert.deepEqual([decision.match.ofId, decision.match.renamed], ["trees-atlanta-grant-park-planting-2026-12-05", false]);
    assert.equal(result.collected.listings.length, 0);
  });

  test("an event the source renamed is still recognized, and flagged so the listing can be renamed", async () => {
    const renamed = { slug: "tree-planting-in-grant-park-a0VUd00000Y8znVMAR", title: "PLANTLANTA Finale: Tree Planting in Grant Park", when: "Sat Dec 05", time: "9am-12pm", area: "Grant Park" };
    const result = await run({ curated: [...CATALOG, ...RETIRED], getter: pages({ [TREES_URL]: treesAtlantaCalendar([renamed]) }) });
    const { decision } = only(result, "duplicate");
    assert.deepEqual([decision.match.ofId, decision.match.renamed], ["trees-atlanta-grant-park-planting-2026-12-05", true]);
    assert.match(buildDiscoveryReport(result, NO_STATE, NOW, TZ), /The source's title differs/);
  });

  test("the same event on two pages of one listing is proposed once", async () => {
    const getter = pages({
      [TREES_URL]: treesAtlantaCalendar([PLANTING], 2),
      "https://www.treesatlanta.org/get-involved/events?epage=2&render=pagination": treesAtlantaCalendar([PLANTING, { ...PLANTING, slug: "planting-again-a0V7", title: "Tree Planting at Grant Park" }]),
    });
    const result = await run({ getter });
    assert.equal(decisions(result, "proposed").length, 1);
    assert.match(only(result, "duplicate").decision.match.how, /same organizer and date/);
  });

  test("conflicting dates and times are never published", async () => {
    // A date that doesn't match its weekday can't be placed at all.
    const wrongDay = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, when: "Fri Nov 21" }]) }) });
    const rejected = only(wrongDay, "rejected").decision.issues[0];
    assert.equal(rejected.code, "missing-date");
    assert.match(rejected.message, /doesn't fall on that weekday/);

    // The event page says 8:30 but its own calendar link says 10:00: a person has to look.
    const listing = jsonLdPage([{ name: "Habitat Restoration", startDate: "2026-11-14T03:30:00-05:00", url: "https://chattnaturecenter.org/events/habitat-restoration/?occurrence=2026-11-14", organizer: { name: "Volunteer Specialist" } }]);
    const detail = mecEventPage({ title: "Habitat Restoration", lines: ["Saturday, November 14 | 8:30AM-12PM"], calendarDates: "20261114T150000Z/20261114T170000Z" });
    const conflicting = await run({ sources: [NATURE], getter: pages({ [NATURE.url]: listing, "https://chattnaturecenter.org/events/habitat-restoration": detail }) });
    assert.ok(only(conflicting, "review").decision.issues.some((i) => i.code === "conflicting-times"));
    assert.equal(conflicting.collected.listings.length, 0);

    // Structured data with the wrong offset: a 3:30 AM start is never published.
    const nature: DiscoverySource = { ...NATURE, detail: undefined };
    const night = await run({ sources: [nature], getter: pages({ [NATURE.url]: listing }) });
    const issue = only(night, "review").decision.issues.find((i) => i.code === "implausible-time");
    assert.match(issue?.message ?? "", /starting at 3:00 local time/);
    assert.equal(night.collected.listings.length, 0);

    // When the event's own page can't be read, the listing's (wrong) time still isn't trusted.
    const detailDown = await run({ sources: [NATURE], getter: pages({ [NATURE.url]: listing, "https://chattnaturecenter.org/events/habitat-restoration": failed("x", "timeout", "no response within 20s") }) });
    assert.equal(detailDown.runs[0].outcome.status, "incomplete");
    assert.ok(only(detailDown, "review").decision.issues.some((i) => i.code === "implausible-time"));
  });

  test("invalid and untrusted URLs are rejected", async () => {
    const page = jsonLdPage([
      { name: "River Cleanup", startDate: "2026-12-05T09:00:00-05:00", url: "http://chattahoochee.org/event/insecure/" },
      { name: "Creek Cleanup", startDate: "2026-12-05T09:00:00-05:00", url: "https://bit.ly/cleanup" },
      { name: "Lake Cleanup", startDate: "2026-12-05T09:00:00-05:00", url: "https://chattahoochee.org.evil.example/event/x/" },
    ]);
    const result = await run({ sources: [{ ...RIVER, mode: "propose" }], getter: pages({ [RIVER.url]: page }) });
    const codes = decisions(result, "rejected").map((j) => (j.decision.kind === "rejected" ? j.decision.issues.map((i) => i.code) : []));
    // The insecure link falls back to the listing page itself (a valid page), so it isn't a URL problem; the others are refused.
    assert.ok(codes.some((c) => c.includes("untrusted-host")));
    assert.equal(decisions(result, "rejected").filter((j) => j.decision.kind === "rejected" && j.decision.issues.some((i) => i.code === "untrusted-host")).length, 2);
    assert.equal(result.collected.listings.length, 0);
  });

  test("a place with no verified coordinates goes to review rather than getting a guessed location", async () => {
    const result = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, slug: "sylvan-a0V5", title: "Tree Planting in Sylvan Hills", area: "Sylvan Hills" }]) }) });
    const issue = only(result, "review").decision.issues[0];
    assert.equal(issue.code, "unknown-location");
    assert.match(issue.message, /"Sylvan Hills" isn't among the verified places for Trees Atlanta events calendar/);
    assert.ok(!TREES_ATLANTA_PLACES.some((p) => p.names.includes("Sylvan Hills")));
  });

  test("a place is identified by the venue's own name, never by the area label (Goldsboro Park, 2026-11-23)", async () => {
    // As Goldsboro Park was on the real calendar before it was verified: the venue isn't
    // on the verified list, but the area label is the name of another park.
    const unverified = { slug: "tree-planting-in-example-park-a0V9", title: "Tree Planting in Example Park", when: "Sat Dec 12", time: "9am-12pm", area: "Candler Park" };
    const result = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([unverified]) }) });
    const issue = only(result, "review").decision.issues[0];
    assert.equal(issue.code, "unknown-location");
    assert.match(issue.message, /"Example Park" isn't among the verified places for Trees Atlanta events calendar/);
    assert.equal(result.collected.listings.length, 0, "never listed with Candler Park's name or coordinates");
    // A trailing note doesn't hide a verified venue, and the area label alone still identifies nothing.
    assert.equal(findPlace("Grant Park (New Time)", TREES_ATLANTA_PLACES)?.venueName, "Grant Park");
    assert.equal(findPlace("Example Park", TREES_ATLANTA_PLACES), null);
    assert.equal(findPlace("Candler Park Neighborhood", TREES_ATLANTA_PLACES), null);
  });

  test("now that Goldsboro Park is verified, it's listed with its own name and coordinates, not Candler Park's", async () => {
    const goldsboro = { slug: "tree-planting-in-goldsboro-park-a0VUd00000Y90bVMAR", title: "Tree Planting in Goldsboro Park", when: "Sat Dec 12", time: "9am-12pm", area: "Candler Park" };
    const result = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([goldsboro]) }) });
    const [listing] = result.collected.listings.map((e) => e.listing);
    assert.ok(listing, "proposed");
    assert.equal(listing.venueName, "Goldsboro Park");
    assert.deepEqual([listing.lat, listing.lng, listing.locationPrecision], [33.77038, -84.34326, "place"]);
    const candler = findPlace("Candler Park", TREES_ATLANTA_PLACES)!;
    assert.notDeepEqual([listing.lat, listing.lng], [candler.lat, candler.lng]);
    assert.deepEqual(catalogProblems([listing]), []);
  });

  test("the parks verified on 2026-11-24 are found by the names Trees Atlanta and OpenStreetMap use", () => {
    const expected: [string, string, string][] = [
      ["Lake Claire Park", "Lake Claire Park", "Atlanta"],
      ["AD Williams Park", "AD Williams Park", "Atlanta"],
      ["A.D. Williams Park", "AD Williams Park", "Atlanta"],
      ["Connally Family Cemetery", "Connally Family Cemetery", "East Point"],
      ["Connally Cemetery", "Connally Family Cemetery", "East Point"],
      ["Legacy Park", "Legacy Park", "Decatur"],
      ["Brownwood Park", "Brownwood Park", "Atlanta"],
      ["Goldsboro Park", "Goldsboro Park", "Atlanta"],
    ];
    for (const [name, venue, city] of expected) {
      const place = findPlace(name, TREES_ATLANTA_PLACES);
      assert.equal(place?.venueName, venue, name);
      assert.equal(place?.city, city, name);
    }
    // Left out on purpose: no verified location yet. A bare "Williams Park" isn't AD Williams Park.
    for (const name of ["Frazer Forest", "Agnes Scott Greenspace", "Chosewood Park", "Williams Park"]) assert.equal(findPlace(name, TREES_ATLANTA_PLACES), null, name);
  });

  test("every source's verified places have unique names, and are in range of the region", () => {
    const withPlaces = SOURCES.filter((s) => s.places?.length);
    assert.ok(withPlaces.some((s) => s.id === "trees-atlanta-calendar"));
    for (const { id, places = [] } of withPlaces) {
      const keys = places.flatMap((p) => p.names.map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
      assert.equal(new Set(keys).size, keys.length, `${id}: a name that matches two places would make the match arbitrary`);
      for (const p of places) {
        assert.ok(distanceMiles(REGION_CENTER, p) <= 40, `${p.venueName} is ${distanceMiles(REGION_CENTER, p).toFixed(1)} miles out`);
        assert.equal(places.filter((q) => q.lat === p.lat && q.lng === p.lng).length, 1, `${p.venueName} shares coordinates with another place`);
      }
    }
  });

  test("places are per source: another organization's \"Legacy Park\" never gets Trees Atlanta's coordinates", async () => {
    // A Keep Forsyth County Beautiful cleanup at a "Legacy Park", with no coordinates or
    // address on the page. Trees Atlanta's Legacy Park is in Decatur; this one may not be.
    const origin = "https://www.keepforsythcountybeautiful.org";
    const cleanup = wixEvent("community-action-crew-litter-clean-up-16", "Community Action Crew- Litter Clean Up", "2027-01-12T18:00:00.000Z", "2027-01-12T20:00:00.000Z", {
      location: { name: "Legacy Park", tbd: false },
    });
    const result = await run({ sources: [KFCB], getter: pages({ [KFCB.url]: wixEventsPage(origin, [cleanup]) }) });
    const issue = only(result, "review").decision.issues[0];
    assert.equal(issue.code, "unknown-location");
    assert.match(issue.message, /"Legacy Park" isn't among the verified places for Keep Forsyth County Beautiful events/);
    assert.equal(result.collected.listings.length, 0, "never listed at Decatur's Legacy Park");
    // The same name still finds Trees Atlanta's own park, and only from its own list.
    assert.equal(findPlace("Legacy Park", TREES_ATLANTA_PLACES)?.city, "Decatur");
    assert.equal(findPlace("Legacy Park", KFCB.places ?? []), null);
    assert.equal(findPlace("Legacy Park", []), null);
  });

  test("only Community Action Crew cleanups get cleanup wording (Anti-Litter TikToks, 2026-11-23)", async () => {
    const origin = "https://www.keepforsythcountybeautiful.org";
    const tiktoks = wixEvent("community-action-crew-anti-litter-tiktoks-5", "Community Action Crew- Anti-Litter TikToks", "2027-02-16T18:00:00.000Z", "2027-02-16T20:00:00.000Z");
    const cleanup = wixEvent("community-action-crew-litter-clean-up-15", "Community Action Crew- Litter Clean Up", "2027-01-05T18:00:00.000Z", "2027-01-05T20:00:00.000Z");
    const result = await run({ sources: [KFCB], getter: pages({ [KFCB.url]: wixEventsPage(origin, [cleanup, tiktoks]) }) });
    const review = only(result, "review");
    assert.equal(review.candidate.title, "Community Action Crew- Anti-Litter TikToks");
    assert.match(review.decision.issues[0].message, /isn't a cleanup/);
    const proposed = only(result, "proposed").decision.listing;
    assert.equal(proposed.sourceUrl, `${origin}/events/community-action-crew-litter-clean-up-15`);
    assert.match(proposed.description, /This one meets at South Forsyth High School area\./);
    assert.ok(!result.collected.listings.some((e) => e.listing.sourceUrl.includes("tiktoks")));
  });

  test("a kind of project nobody has verified, and anything from a review-only source, is only reported", async () => {
    const odd = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, slug: "nursery-a0V6", title: "Nursery Care in Grant Park" }]) }) });
    assert.match(only(odd, "review").decision.issues[0].message, /"Nursery Care" is a kind of Trees Atlanta project nobody has verified yet/);

    // A review-only source never proposes, even a find that would otherwise be listed.
    const page = jsonLdPage([{ name: "Big Creek Cleanup", startDate: "2026-12-05T09:00:00-05:00", endDate: "2026-12-05T12:00:00-05:00", url: "https://chattahoochee.org/event/big-creek-cleanup/", location: { name: "Big Creek Park", geo: { latitude: 34.0347, longitude: -84.3103 } } }]);
    const reviewOnly: DiscoverySource = {
      ...RIVER,
      mode: "review-only",
      detail: undefined,
      listing: () => ({ summary: "s", description: "d", category: "environment", tags: [], ageNote: null, signup: { label: "Register", site: "the site", note: "n" }, availabilityDetail: "Not checked." }),
    };
    const river = await run({ sources: [reviewOnly], getter: pages({ [RIVER.url]: page }) });
    assert.match(only(river, "review").decision.issues[0].message, /this source is review-only/);
    assert.equal(river.collected.listings.length, 0);
  });

  test("a cancelled event is rejected, and taken down if it was already listed", async () => {
    const page = (status?: string) => jsonLdPage([{ name: "Big Creek Cleanup", startDate: "2026-12-05T09:00:00-05:00", endDate: "2026-12-05T12:00:00-05:00", url: "https://chattahoochee.org/event/big-creek-cleanup/", ...(status ? { eventStatus: status } : {}), location: { name: "Big Creek Park", geo: { latitude: 34.0347, longitude: -84.3103 } } }]);
    const river: DiscoverySource = { ...RIVER, mode: "propose", listing: () => ({ summary: "s", description: "d", category: "environment", tags: [], ageNote: null, signup: { label: "Register", site: "the site", note: "n" }, availabilityDetail: "Not checked." }) };
    const first = await run({ sources: [river], getter: pages({ [RIVER.url]: page() }) });
    assert.equal(first.collected.listings.length, 1);
    const second = await run({ sources: [river], collected: first.collected, getter: pages({ [RIVER.url]: page("https://schema.org/EventCancelled") }) });
    assert.equal(only(second, "rejected").decision.issues[0].code, "cancelled");
    assert.equal(second.collected.listings.length, 0);
    assert.match(second.removed[0].reason, /marks it as cancelled/);
  });
});

describe("discovery run: sources that fail", () => {
  const listed = async () => (await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([PLANTING]) }) })).collected;

  test("a temporary network failure changes nothing and is reported, never read as 'the events are gone'", async () => {
    const collected = await listed();
    const result = await run({ collected, getter: pages({ [TREES_URL]: failed(TREES_URL, "network", "network error") }) });
    assert.deepEqual(result.collected, collected, "existing listings are untouched");
    assert.deepEqual([result.removed.length, result.flaggedMissing.length], [0, 0]);
    assert.deepEqual(result.runs[0].outcome, { status: "failed", kind: "network", message: "network error" });
    assert.equal(result.state.sources[TREES.id].status, "failing");
    const report = buildDiscoveryReport(result, NO_STATE, NOW, TZ);
    assert.match(report, /Trees Atlanta events calendar\*\* \(.*\): failed \(network error\).*Its existing listings were left untouched/);
    assert.equal(summarize(result, NOW).sourcesNeedingAttention, 1);
  });

  test("a source blocked by robots.txt or the site is recorded as blocked, and nothing is fetched around it", async () => {
    const collected = await listed();
    for (const [kind, message] of [["robots-disallowed", "robots.txt disallows www.treesatlanta.org/get-involved/events/"], ["blocked", "access refused (HTTP 403)"]] as const) {
      const getter = pages({ [TREES_URL]: failed(TREES_URL, kind, message) });
      const result = await run({ collected, getter });
      assert.equal(result.state.sources[TREES.id].status, "blocked");
      assert.deepEqual(result.collected, collected);
      assert.deepEqual(getter.requested, [TREES_URL], "one attempt, no retries through other pages");
    }
  });

  test("a changed page structure is reported as such, and existing listings stay", async () => {
    const collected = await listed();
    const result = await run({ collected, getter: pages({ [TREES_URL]: "<html><body><main><h1>Our new events page</h1></main></body></html>" }) });
    assert.equal(result.runs[0].outcome.status, "changed");
    assert.equal(result.state.sources[TREES.id].status, "changed");
    assert.deepEqual(result.collected, collected);
    assert.match(buildDiscoveryReport(result, NO_STATE, NOW, TZ), /page changed: the events calendar no longer has its list of event cards/);
  });

  test("a later page failing makes the source 'incomplete': finds are kept, but absences prove nothing", async () => {
    const collected = await listed();
    const getter = pages({
      [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, slug: "candler-a0V8", title: "Tree Planting in Candler Park", area: "Candler Park" }], 2),
      "https://www.treesatlanta.org/get-involved/events?epage=2&render=pagination": failed("x", "timeout", "no response within 20s"),
    });
    const result = await run({ collected, getter });
    assert.equal(result.runs[0].outcome.status, "incomplete");
    assert.equal(decisions(result, "proposed").length, 1);
    assert.equal(result.flaggedMissing.length, 0, "Grant Park wasn't seen, but page 2 wasn't read");
    assert.equal(result.collected.listings.length, 2);
  });

  test("health is recorded on transitions only, and recovery is reported", async () => {
    const down = await run({ getter: pages({ [TREES_URL]: failed(TREES_URL, "timeout", "no response within 20s") }) });
    assert.deepEqual(down.state.sources[TREES.id], { status: "failing", since: "2026-11-10", detail: "no response within 20s" });
    const later = new Date("2026-11-17T15:00:00Z");
    const stillDown = await run({ state: down.state, now: later, getter: pages({ [TREES_URL]: failed(TREES_URL, "timeout", "no response within 20s") }) });
    assert.deepEqual(stillDown.state, down.state, "the same failure a week later rewrites nothing");
    assert.match(buildDiscoveryReport(stillDown, down.state, later, TZ), /In this state since 2026-11-10/);
    const back = await run({ state: down.state, now: later, getter: pages({ [TREES_URL]: treesAtlantaCalendar([]) }) });
    assert.deepEqual(back.state.sources[TREES.id], { status: "ok", since: "2026-11-17" });
    assert.match(buildDiscoveryReport(back, down.state, later, TZ), /is readable again \(it was failing since 2026-11-10\)/);
  });
});

describe("discovery run: keeping collected listings right over time", () => {
  const first = () => run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([PLANTING]) }) });

  test("running again with nothing changed rewrites nothing (no empty pull requests)", async () => {
    const one = await first();
    const two = await run({ collected: one.collected, state: one.state, now: new Date("2026-11-11T15:00:00Z"), getter: pages({ [TREES_URL]: treesAtlantaCalendar([PLANTING]) }) });
    assert.equal(JSON.stringify(two.collected), JSON.stringify(one.collected));
    assert.equal(JSON.stringify(two.state), JSON.stringify(one.state));
    assert.equal(only(two, "unchanged").decision.id, "trees-atlanta-tree-planting-in-grant-park-2026-11-21");
    const s = summarize(two, NOW);
    assert.deepEqual([s.proposed, s.updated, s.removed], [0, 0, 0]);
  });

  test("a changed time or title updates the listing in place, keeping its ID (and so students' saves)", async () => {
    const one = await first();
    const moved = { ...PLANTING, title: "Tree Planting in Grant Park (New Time)", time: "10am-1pm" };
    const two = await run({ collected: one.collected, getter: pages({ [TREES_URL]: treesAtlantaCalendar([moved]) }) });
    const { decision } = only(two, "updated");
    assert.equal(decision.listing.id, "trees-atlanta-tree-planting-in-grant-park-2026-11-21");
    assert.deepEqual(decision.changes, ["title", "startsAt", "endsAt"]);
    assert.equal(two.collected.listings[0].listing.kind === "event" && two.collected.listings[0].listing.startsAt, "2026-11-21T15:00:00.000Z");
    assert.equal(two.collected.listings[0].discovery.firstSeen, "2026-11-10");
  });

  test("a listing the source stops showing is flagged first, and removed only if it's still gone next time", async () => {
    const one = await first();
    const gone = pages({ [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, slug: "other-a0V9", title: "Tree Planting in Candler Park", area: "Candler Park" }]) });
    const two = await run({ collected: one.collected, getter: gone });
    assert.equal(two.flaggedMissing.length, 1);
    assert.equal(two.collected.listings.find((e) => e.listing.id.includes("grant-park"))?.discovery.missingSince, "2026-11-10");
    assert.equal(two.removed.length, 0, "still listed after one absence");
    assert.match(buildDiscoveryReport(two, NO_STATE, NOW, TZ), /its source loaded fine but no longer shows it/);

    const three = await run({ collected: two.collected, now: new Date("2026-11-17T15:00:00Z"), getter: gone });
    assert.match(three.removed[0].reason, /hasn't shown it since 2026-11-10/);
    assert.ok(!three.collected.listings.some((e) => e.listing.id.includes("grant-park")));

    // If it reappears instead, the flag is cleared and nothing is removed.
    const back = await run({ collected: two.collected, now: new Date("2026-11-17T15:00:00Z"), getter: pages({ [TREES_URL]: treesAtlantaCalendar([PLANTING]) }) });
    assert.equal(back.collected.listings.find((e) => e.listing.id.includes("grant-park"))?.discovery.missingSince, undefined);
    assert.equal(back.removed.filter((r) => r.entry.listing.id.includes("grant-park")).length, 0);
  });

  describe("a source that suddenly loses most of its listings is held, never emptied", () => {
    // Four verified parks on four different dates, so none is a duplicate of another.
    const FOUR = [
      ["Grant Park", "Sat Nov 21"],
      ["Candler Park", "Sun Nov 22"],
      ["Goldsboro Park", "Sat Nov 28"],
      ["Brownwood Park", "Sun Nov 29"],
    ].map(([area, when], i) => ({ ...PLANTING, slug: `park-${i}-a0V2${i}`, title: `Tree Planting in ${area}`, area, when }));
    const listedFour = async () => (await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar(FOUR) }) })).collected;

    test("an empty calendar that still loads flags and removes nothing, and is reported as a page problem", async () => {
      const collected = await listedFour();
      assert.equal(collected.listings.length, 4);
      const later = new Date("2026-11-11T15:00:00Z");
      const result = await run({ collected, now: later, getter: pages({ [TREES_URL]: treesAtlantaCalendar([]) }) });
      assert.deepEqual([result.flaggedMissing.length, result.removed.length], [0, 0]);
      assert.deepEqual(result.collected, collected, "listings untouched, no missing flags set");
      assert.equal(result.runs[0].outcome.status, "incomplete");
      assert.equal(result.state.sources[TREES.id].status, "incomplete");
      assert.match(buildDiscoveryReport(result, NO_STATE, later, TZ), /4 of the 4 listings it should show are missing at once/);
      assert.equal(summarize(result, later).sourcesNeedingAttention, 1);

      // Two runs in a row of the same thing still removes nothing.
      const again = await run({ collected: result.collected, state: result.state, now: new Date("2026-11-17T15:00:00Z"), getter: pages({ [TREES_URL]: treesAtlantaCalendar([]) }) });
      assert.deepEqual([again.flaggedMissing.length, again.removed.length, again.collected.listings.length], [0, 0, 4]);
    });

    test("three of four missing at once is held too", async () => {
      const collected = await listedFour();
      const result = await run({ collected, getter: pages({ [TREES_URL]: treesAtlantaCalendar(FOUR.slice(0, 1)) }) });
      assert.equal(result.flaggedMissing.length, 0);
      assert.equal(result.runs[0].outcome.status, "incomplete");
    });

    test("ordinary churn (one or two gone) is still flagged as usual", async () => {
      const collected = await listedFour();
      for (const kept of [3, 2]) {
        const result = await run({ collected, getter: pages({ [TREES_URL]: treesAtlantaCalendar(FOUR.slice(0, kept)) }) });
        assert.equal(result.runs[0].outcome.status, "ok");
        assert.equal(result.flaggedMissing.length, 4 - kept);
      }
    });

    test("events that have ended don't count toward the threshold, and still drop out by date", async () => {
      // Three end by Nov 23; the fourth (Nov 29) is still on the calendar then.
      const collected = await listedFour();
      const later = new Date("2026-11-29T05:00:00Z");
      const result = await run({ collected, now: later, getter: pages({ [TREES_URL]: treesAtlantaCalendar(FOUR.slice(3)) }) });
      assert.equal(result.runs[0].outcome.status, "ok");
      assert.deepEqual(result.removed.map((r) => r.reason), ["it has ended", "it has ended", "it has ended"]);
      assert.equal(result.flaggedMissing.length, 0);
    });

    test("listings beyond what this read reached don't dilute the threshold", async () => {
      // Four near listings plus four in December; this read covers only one page, ending Nov 29.
      const far = FOUR.map((e, i) => ({ ...e, slug: `far-${i}-a0V5${i}`, when: ["Sat Dec 5", "Sun Dec 6", "Sat Dec 12", "Sun Dec 13"][i] }));
      const collected = (await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([...FOUR, ...far]) }) })).collected;
      assert.equal(collected.listings.length, 8);
      const limited: DiscoverySource = { ...TREES, maxPages: 1 };
      const result = await run({ sources: [limited], collected, getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ ...FOUR[3] }], 2) }) });
      assert.equal(result.runs[0].outcome.status, "incomplete", "3 of the 4 visible listings are gone");
      assert.equal(result.flaggedMissing.length, 0);
    });
  });

  test("an event beyond what the listing reached this run isn't treated as missing", async () => {
    const far = { ...PLANTING, slug: "far-a0V10", when: "Sat Dec 12" };
    const one = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([far]) }) });
    // Next run: the first page ends on Nov 21 and there are more pages than we read.
    const limited: DiscoverySource = { ...TREES, maxPages: 1 };
    const two = await run({ sources: [limited], collected: one.collected, getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ ...PLANTING, slug: "near-a0V11", title: "Tree Planting in Candler Park", area: "Candler Park" }], 2) }) });
    assert.equal(two.flaggedMissing.length, 0);
  });

  test("ended events are dropped from the collected file by themselves", async () => {
    const one = await first();
    const later = new Date("2026-11-22T15:00:00Z");
    const two = await run({ collected: one.collected, now: later, getter: pages({ [TREES_URL]: failed(TREES_URL, "network", "network error") }) });
    assert.equal(two.collected.listings.length, 0);
    assert.equal(two.removed[0].reason, "it has ended");
  });

  test("an event that ended isn't also reported as missing (report of 2026-11-23)", async () => {
    const one = await first();
    // The source loads fine but no longer shows the (ended) event.
    const later = new Date("2026-11-22T15:00:00Z");
    const two = await run({ collected: one.collected, now: later, getter: pages({ [TREES_URL]: treesAtlantaCalendar([]) }) });
    assert.deepEqual(two.removed.map((r) => r.reason), ["it has ended"]);
    assert.equal(two.flaggedMissing.length, 0);
    assert.doesNotMatch(buildDiscoveryReport(two, NO_STATE, later, TZ), /no longer shows it/);
  });
});

describe("program-name watches", () => {
  const NFCC = ROLE_WATCHES.find((w) => w.id === "nfcc-student-roles")!;
  const page = (roles: string[]) => `<html><body>${roles.map((r) => `<p><a href="#">Sign Up to Volunteer ${r}</a></p>`).join("")}</body></html>`;
  const KNOWN = ["in Childcare", "in the Food Pantry/Thrift Shop", "at the Thrift Donor Door"];

  test("a new program name on an official page is flagged for a person, never listed automatically", async () => {
    const result = await run({ sources: [], watches: [NFCC], getter: pages({ [NFCC.url]: page([...KNOWN, "in the Warehouse"]) }) });
    assert.deepEqual(result.watches[0].unknown, ["Warehouse"]);
    assert.equal(result.collected.listings.length, 0);
    assert.match(buildDiscoveryReport(result, NO_STATE, NOW, TZ), /\*\*Warehouse\*\* \(NFCC student volunteering page\): a program name that isn't in the catalog/);
    assert.equal(summarize(result, NOW).review, 1);
  });

  test("known names raise nothing; a rewritten page is reported as changed rather than 'nothing new'", async () => {
    const same = await run({ sources: [], watches: [NFCC], getter: pages({ [NFCC.url]: page(KNOWN) }) });
    assert.deepEqual([same.watches[0].unknown, same.watches[0].outcome.status], [[], "ok"]);
    const rewritten = await run({ sources: [], watches: [NFCC], getter: pages({ [NFCC.url]: "<html><body><h1>Volunteer with us</h1></body></html>" }) });
    assert.equal(rewritten.watches[0].outcome.status, "changed");
    assert.equal(rewritten.state.sources[NFCC.id].status, "changed");
  });
});

describe("the report", () => {
  test("shows what was read, what's proposed and why the rest isn't", async () => {
    const result = await run({
      curated: [...CATALOG, ...RETIRED],
      getter: pages({
        [TREES_URL]: treesAtlantaCalendar([
          PLANTING,
          { slug: "tree-planting-in-grant-park-a0VUd00000Y8znVMAR", title: "Tree Planting in Grant Park", when: "Sat Dec 05", time: "9am-12pm", area: "Grant Park" },
          { ...PLANTING, slug: "sylvan-a0V5", title: "Tree Planting in Sylvan Hills", area: "Sylvan Hills" },
          { ...PLANTING, slug: "old-a0V6", when: "Sat Nov 07" },
          { ...PLANTING, slug: "care-a0V3", title: "Tree Care in Grant Park", when: "Tue Nov 17", time: "8am-11am" },
        ]),
      }),
    });
    const report = buildDiscoveryReport(result, NO_STATE, NOW, TZ);
    assert.match(report, /Read 1 of 1 sources completely\. 1 new listing\(s\) proposed; 0 updated; 0 removed; 1 item\(s\) need a person; 0 source\(s\) need attention\./);
    assert.match(report, /\| \[Trees Atlanta events calendar\]\(.*\) \| read \| 1 \| 5 \| 1 \| 0 \| 0 \| 1 \| 1 \| 1 \| 0 \| 1 \|/);
    assert.match(report, /### Proposed listings \(1\)[\s\S]*ID `trees-atlanta-tree-planting-in-grant-park-2026-11-21`/);
    assert.match(report, /Availability shown: "Openings not confirmed"/);
    assert.match(report, /### Needs manual review \(1\)[\s\S]*Sylvan Hills/);
    assert.match(report, /### Duplicates not added \(1\)[\s\S]*trees-atlanta-grant-park-planting-2026-12-05/);
    assert.match(report, /\*\*ended\*\* \(1\)/);
    assert.match(report, /1 from Trees Atlanta events calendar: on a weekday, during school hours/);
    assert.deepEqual(summarize(result, NOW), { checkedAt: "2026-11-10T15:00:00Z", proposed: 1, updated: 0, removed: 0, review: 1, sourcesNeedingAttention: 0 });
  });
});

describe("text from web pages in the report", () => {
  test("can't inject Markdown, HTML, links or mentions into the pull request or issue", async () => {
    assert.equal(plain("Cleanup <img src=x onerror=alert(1)> [click](https://evil.example) @everyone"), "Cleanup \\<img src=x onerror=alert\\(1\\)\\> \\[click\\]\\(https://evil.example\\) @\u200beveryone");
    assert.equal(plain("line one\n\n## Heading\n- item"), "line one \\#\\# Heading - item");
    assert.equal(plain("x".repeat(500)).length, 200);
    assert.equal(plain(null), "");
    const evil = { ...PLANTING, slug: "evil-a0V12", title: "Tree Planting in Sylvan Hills</details> @maintainer [x](https://evil.example)", area: "Sylvan Hills" };
    const report = buildDiscoveryReport(await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([evil]) }) }), NO_STATE, NOW, TZ);
    assert.ok(!report.includes("</details> @maintainer"), "the page's markup isn't passed through");
    assert.ok(!report.includes("[x](https://evil.example)"), "no live link");
    assert.ok(report.includes("@\u200bmaintainer"));
  });
});

describe("the collected listings that are published", () => {
  test("pass every catalog rule, alongside the curated catalog", () => {
    assert.deepEqual(catalogProblems(LISTINGS), []);
    assert.equal(new Set(LISTINGS.map((o) => o.id)).size, LISTINGS.length, "no ID is used twice across curated and collected");
  });

  test("every proposing source's sign-up hosts say why openings aren't checked automatically", () => {
    // Caught only when a source's first listing reached collected.json (Riverkeeper,
    // 2026-11-24), so it's checked for every source up front.
    for (const s of SOURCES.filter((x) => x.mode === "propose")) {
      for (const host of s.allowedHosts) assert.ok(manualAvailabilityReason(`https://${host}/`), `${s.id}: no note for ${host}`);
    }
  });

  test("are marked as collected, come from a registered source, and never claim open sign-up", () => {
    for (const entry of COLLECTED_ENTRIES) {
      const { listing, discovery } = entry;
      assert.equal(listing.collectionMethod, "collected", listing.id);
      const from = SOURCES.find((s) => s.id === discovery.sourceId);
      assert.ok(from, `${listing.id}: unknown source ${discovery.sourceId}`);
      assert.ok(from.allowedHosts.includes(new URL(listing.sourceUrl).hostname), `${listing.id}: page isn't on the source's site`);
      assert.notEqual(listing.availability.status, "open", `${listing.id}: discovery never marks sign-up open`);
      assert.ok(manualAvailabilityReason(listing.signup.url), `${listing.id}: no note on why availability isn't checked automatically`);
      assert.match(discovery.firstSeen, /^\d{4}-\d{2}-\d{2}$/);
    }
    assert.equal(COLLECTED.length, COLLECTED_ENTRIES.length);
  });

  test("don't duplicate anything in the curated catalog", () => {
    const curated = CATALOG.map(comparableListing);
    for (const listing of COLLECTED) {
      assert.equal(findDuplicate(comparableListing(listing), curated), null, listing.id);
    }
  });

  test("every source and watch is well-formed", () => {
    assert.equal(new Set([...SOURCES.map((s) => s.id), ...ROLE_WATCHES.map((w) => w.id)]).size, SOURCES.length + ROLE_WATCHES.length);
    for (const s of SOURCES) {
      const url = new URL(s.url);
      assert.equal(url.protocol, "https:", s.id);
      assert.ok(s.allowedHosts.includes(url.hostname), `${s.id}: its own host must be allowed`);
      assert.ok(s.maxPages >= 1 && s.maxPages <= 5, `${s.id}: page limit keeps traffic small`);
      assert.ok(s.maxMiles > 0 && s.maxMiles <= 40, s.id);
    }
    for (const w of ROLE_WATCHES) assert.ok(w.pattern.global && w.known.length > 0, w.id);
    for (const rule of IGNORED) assert.ok(SOURCES.some((s) => s.id === rule.sourceId) && rule.reason.length > 20, rule.sourceId);
  });
});

describe("location tiers in discovery", () => {
  // The Dec 19, 2026 Atlanta Cleanup as the calendar's JSON-LD gives it: no location,
  // and a description cut short before the site and youth rules.
  const EVENT_URL = "https://chattahoochee.org/event/atlanta-cleanup-25/";
  const calendar = (extra: Record<string, unknown> = {}) =>
    jsonLdPage([
      {
        name: "Atlanta Cleanup",
        startDate: "2026-12-19T09:00:00-05:00",
        endDate: "2026-12-19T12:00:00-05:00",
        url: EVENT_URL,
        description: "Chattahoochee Riverkeeper is pleased to host this last cleanup of 2026 to continue our efforts toward a Trash-Free Chattahoochee on Saturday, December 19 from 9am to 12pm. The exact address&hellip;",
        ...extra,
      },
    ]);
  const river = (paragraphs = RIVERKEEPER_ATLANTA_CLEANUP, title = "Atlanta Cleanup", extra: Record<string, unknown> = {}) => {
    const getter = pages({ [RIVER.url]: calendar(extra), [EVENT_URL]: riverkeeperEventPage(title, paragraphs) });
    return { getter, result: run({ sources: [RIVER], getter }) };
  };
  const without = (text: RegExp) => RIVERKEEPER_ATLANTA_CLEANUP.map((p) => p.replace(text, ""));

  test("a Riverkeeper cleanup whose page says the site is sent later is listed with no coordinates", async () => {
    const { getter, result } = river();
    const { decision } = only(await result, "proposed");
    const l = decision.listing;
    assert.deepEqual(getter.requested, [RIVER.url, EVENT_URL], "the cleanup's own page is read once");
    assert.equal(l.locationPrecision, "undisclosed");
    assert.deepEqual([l.lat, l.lng, l.venueName, l.address, l.zip], [null, null, null, null, null], "never the office address in the sidebar, never a guess");
    assert.equal(l.city, "Usually inside I-285");
    assert.match(l.locationNote ?? "", /sends the exact address to registered volunteers a week before/);
    assert.equal(l.locationSource, undefined);
    // Ages from the page's own youth rule, read strictly.
    assert.deepEqual([l.minAge, l.guardianRequiredUnder], [10, 17]);
    assert.match(l.ageNote ?? "", /Youth between the ages of 10 \(minimum age\) and 16 must have a Parent\/Guardian onsite/);
    assert.match(l.description, /Gloves and cleanup supplies are provided\./);
    assert.equal(l.availability.status, "unverified", "registration is never marked open");
    assert.equal(decision.fields.location, "missing", "the site isn't stated, even though the listing is shown");
    assert.deepEqual(catalogProblems([l]), []);
    assert.equal(locationSummary(l, null), "Location shared after sign-up · Usually inside I-285");
    // The report says plainly that the location isn't announced.
    const report = buildDiscoveryReport(await result, NO_STATE, NOW, TZ);
    assert.match(report, /Location: not announced, shown as "Usually inside I-285" with no distance/);
    assert.match(report, /Ages: 10\+, under 17 with an adult\. Age note shown: "Chattahoochee Riverkeeper says: \\?"Youth between the ages of 10/);
  });

  test("without the page's own statement that the site is sent later, or where it generally is, it goes to review", async () => {
    for (const missing of [/The exact address will be provided to registered volunteers a week before the event, but /, /generally the cleanup is ITP\. /]) {
      const { result } = river(without(missing));
      const issue = only(await result, "review").decision.issues[0];
      assert.equal(issue.code, "unknown-location", missing.source);
      assert.equal((await result).collected.listings.length, 0);
    }
  });

  test("only the event's description is read from its page: not the menu, the sidebar's office address, or a cut tag", () => {
    const read = extractEventPageText(riverkeeperEventPage("Atlanta Cleanup", RIVERKEEPER_ATLANTA_CLEANUP), "tribe-events-single", 'class="title-container"');
    assert.ok(read.recognized);
    assert.equal(read.title, "Atlanta Cleanup");
    assert.match(read.text, /^VOLUNTEER REGISTRATION OPEN\nEvent Details\nChattahoochee Riverkeeper is pleased/);
    assert.match(read.text, /Everyone must register individually\. Thank you for volunteering!\nRegister here$/);
    assert.doesNotMatch(read.text, /Waterfest|Smyrna|River View Road|<|margin/);
    // A page that has changed shape is reported, not guessed at.
    assert.equal(extractEventPageText("<html><h1>Atlanta Cleanup</h1></html>", "tribe-events-single", 'class="title-container"').recognized, false);
  });

  test("a save-the-date page (no registration details yet) isn't listed until its page says more", async () => {
    // As the Jan 2, 2027 page reads on 2026-11-24.
    const { result } = river(["Save the date! Join CRK for our first cleanup of the new year on a tributary to the Chattahoochee River in Atlanta. More details to come."]);
    assert.equal(only(await result, "review").decision.issues[0].code, "unknown-location");
  });

  test("a cleanup whose calendar entry names a site isn't treated as unannounced", async () => {
    const { result } = river(RIVERKEEPER_ATLANTA_CLEANUP, "Atlanta Cleanup", { location: { name: "Morgan Falls Overlook Park" } });
    const issue = only(await result, "review").decision.issues[0];
    assert.match(issue.message, /"Morgan Falls Overlook Park" isn't among the verified places/);
  });

  test("a cleanup without the youth rule we've read goes to review for its ages", async () => {
    const { result } = river(without(/Youth between the ages of 10 \(minimum age\) and 16 must have a Parent\/Guardian onsite under their supervision the duration of the cleanup\./));
    assert.match(only(await result, "review").decision.issues[0].message, /doesn't state the youth participation rule/);
  });

  test("an event page that isn't this cleanup's (a different title) adds nothing", async () => {
    const { result } = river(RIVERKEEPER_ATLANTA_CLEANUP, "Paddle the Hooch Fundraiser");
    const r = await result;
    assert.equal(only(r, "review").decision.issues[0].code, "unknown-location");
    assert.equal(r.runs[0].outcome.status, "incomplete");
    assert.match(r.runs[0].outcome.status === "incomplete" ? r.runs[0].outcome.reason : "", /titled "Paddle the Hooch Fundraiser", so it wasn't used/);
  });

  // Approximate areas: synthetic, since none is confirmed yet. The coordinates here
  // stand in for an official boundary's center.
  const AREAS: Area[] = [
    { names: ["Peoplestown"], label: "Peoplestown, Atlanta", lat: 33.73, lng: -84.385, source: "the center of the example Peoplestown boundary" },
    { names: ["Lake Claire"], label: "Lake Claire, Atlanta", lat: 33.766, lng: -84.329, source: "the center of the example Lake Claire boundary" },
  ];
  const withAreas: DiscoverySource = { ...TREES, areas: AREAS };
  const peoplestown = { slug: "tree-planting-in-peoplestown-a0VUd00000XvTOxMAN", title: "Tree Planting in Peoplestown", when: "Sat Dec 05", time: "9am-12pm", area: "Peoplestown" };
  const frazer = { slug: "forest-restoration-in-frazer-forest-a0VUd00000YbfWrMAJ", title: "Forest Restoration in Frazer Forest", when: "Sat Dec 05", time: "9am-12pm", area: "Lake Claire" };

  test("a neighborhood on the source's area list is listed as approximate, saying whose boundary center it is", async () => {
    const result = await run({ sources: [withAreas], getter: pages({ [TREES_URL]: treesAtlantaCalendar([peoplestown]) }) });
    const l = only(result, "proposed").decision.listing;
    assert.equal(l.locationPrecision, "area");
    assert.deepEqual([l.lat, l.lng, l.city, l.venueName], [33.73, -84.385, "Peoplestown, Atlanta", null]);
    assert.equal(l.locationSource, "the center of the example Peoplestown boundary");
    assert.equal(l.locationNote, undefined);
    assert.deepEqual(catalogProblems([l]), []);
    assert.match(locationSummary(l, null), /· Approximate location$/);
    assert.match(buildDiscoveryReport(result, NO_STATE, NOW, TZ), /Location: approximate, shown as "Peoplestown, Atlanta": the map point is the center of the example Peoplestown boundary/);
  });

  test("an unverified venue in a listed area keeps its name, at the area's approximate location", async () => {
    const result = await run({ sources: [withAreas], getter: pages({ [TREES_URL]: treesAtlantaCalendar([frazer]) }) });
    const l = only(result, "proposed").decision.listing;
    assert.deepEqual([l.venueName, l.city, l.locationPrecision], ["Frazer Forest", "Lake Claire, Atlanta", "area"]);
  });

  test("a verified place still wins over its area, and areas are per source", async () => {
    const grant = { slug: "tree-planting-in-grant-park-a0VUd00000Y8znVMAR", title: "Tree Planting in Grant Park", when: "Sat Dec 05", time: "9am-12pm", area: "Peoplestown" };
    const result = await run({ sources: [withAreas], getter: pages({ [TREES_URL]: treesAtlantaCalendar([grant]) }) });
    assert.equal(only(result, "proposed").decision.listing.locationPrecision, "place");
    assert.equal(findArea("Peoplestown", KFCB.areas ?? []), null);
  });

  test("Trees Atlanta's real areas: official boundary centers, and nothing for a bare \"Decatur\" label (2026-11-24)", async () => {
    // As the real calendar lists them: the area label, or (Peoplestown) only the title.
    const real = await run({
      getter: pages({
        [TREES_URL]: treesAtlantaCalendar([
          { ...peoplestown, area: "" },
          frazer,
          { slug: "tree-planting-in-vine-city-a0VUd00000Y8ykzMAB", title: "Tree Planting in Vine City", when: "Sat Dec 05", time: "9am-12pm", area: "Vine City" },
          { slug: "tree-pruning-in-oakland-city-a0VUd00000YwkjdMAB", title: "Tree Pruning in Oakland City", when: "Sat Dec 05", time: "9am-11:30am", area: "Oakland City" },
          { slug: "tree-planting-in-east-atlanta-a0VUd00000YwOG5MAN", title: "Tree Planting in East Atlanta", when: "Sat Dec 12", time: "9am-12pm", area: "East Atlanta" },
          { slug: "forest-restoration-in-the-agnes-scott-greenspace-a0VUd00000YAGzBMAX", title: "Forest Restoration in the Agnes Scott Greenspace", when: "Sat Dec 12", time: "9am-12pm", area: "Decatur" },
        ]),
      }),
    });
    const proposed = decisions(real, "proposed").map((j) => (j.decision.kind === "proposed" ? j.decision.listing : null)!);
    const where = Object.fromEntries(proposed.map((l) => [l.title, [l.venueName, l.city, l.locationPrecision, l.lat, l.lng]]));
    assert.deepEqual(where, {
      "Tree Planting in Peoplestown": [null, "Peoplestown, Atlanta", "area", 33.72687, -84.38664],
      "Forest Restoration in Frazer Forest": ["Frazer Forest", "Lake Claire, Atlanta", "area", 33.76532, -84.32651],
      "Tree Planting in Vine City": [null, "Vine City, Atlanta", "area", 33.75907, -84.41014],
      "Tree Pruning in Oakland City": [null, "Oakland City, Atlanta", "area", 33.7255, -84.42675],
      "Tree Planting in East Atlanta": [null, "East Atlanta, Atlanta", "area", 33.73447, -84.33616],
      "Forest Restoration in the Agnes Scott Greenspace": [null, "Agnes Scott Greenspace, Decatur", "area", 33.77102, -84.29621],
    });
    for (const l of proposed) {
      assert.match(l.locationSource ?? "", /^the center of the City of (Atlanta's official .+ neighborhood boundary|Decatur's official boundary \(.+\))$/, l.title);
      assert.deepEqual(catalogProblems([l]), [], l.title);
    }
    assert.equal(decisions(real, "review").length, 0);
    // A bare "Decatur" label can also mean the larger Decatur mailing area, so it
    // never matches an area: only the greenspace's own name does.
    assert.equal(findArea("Decatur", TREES_ATLANTA_AREAS), null);
    const elsewhere = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([{ slug: "forest-restoration-in-example-woods-a0V8", title: "Forest Restoration in Example Woods", when: "Sat Dec 12", time: "9am-12pm", area: "Decatur" }]) }) });
    assert.equal(only(elsewhere, "review").decision.issues[0].code, "unknown-location");
    // A verified park in one of these neighborhoods is still listed at the park.
    assert.equal(findPlace("Lake Claire Park", TREES_ATLANTA_PLACES)?.precision, "place");
  });

  test("every source's areas are in range, uniquely named, and say whose official boundary they're the center of", () => {
    for (const s of SOURCES) {
      const areas = s.areas ?? [];
      const keys = areas.flatMap((a) => a.names.map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()));
      assert.equal(new Set(keys).size, keys.length, s.id);
      for (const a of areas) {
        assert.ok(distanceMiles(REGION_CENTER, a) <= s.maxMiles, `${a.label} is out of ${s.id}'s range`);
        assert.match(a.source, /^the center of .*\bofficial\b/, a.label);
        assert.ok(!findPlace(a.names[0], s.places ?? []), `${a.label} is also a verified place`);
      }
    }
  });

  test("an approximate area still has to be within the source's range", async () => {
    const far: DiscoverySource = { ...TREES, areas: [{ names: ["Peoplestown"], label: "Far away", lat: 32.08, lng: -81.09, source: "the center of a boundary in Savannah" }] };
    const result = await run({ sources: [far], getter: pages({ [TREES_URL]: treesAtlantaCalendar([peoplestown]) }) });
    assert.equal(only(result, "rejected").decision.issues[0].code, "too-far");
  });
});

describe("bot commit messages say what changed and why", () => {
  const CANDLER = { ...PLANTING, slug: "candler-a0V40", title: "Tree Planting in Candler Park", area: "Candler Park", when: "Sun Nov 22" };
  const RUN = "https://github.com/example/repo/actions/runs/1";

  test("each listing added, updated, flagged or removed is named with its source and reason", async () => {
    const one = await run({ getter: pages({ [TREES_URL]: treesAtlantaCalendar([PLANTING, CANDLER]) }) });
    const added = discoveryCommitMessage(one, TZ, RUN);
    const [subject, blank] = added.split("\n");
    assert.equal(subject, "Discovery: add 2 collected listings");
    assert.equal(blank, "");
    assert.match(added, /^- trees-atlanta-tree-planting-in-grant-park-2026-11-21: Tree Planting in Grant Park, Saturday, November 21, 2026, 9:00 AM.*\(from trees-atlanta-calendar\)$/m);
    assert.match(added, /\nAutomatic discovery: https:\/\/github\.com\/example\/repo\/actions\/runs\/1\n$/);

    const moved = { ...PLANTING, time: "10am-1pm" };
    const two = await run({ collected: one.collected, state: one.state, getter: pages({ [TREES_URL]: treesAtlantaCalendar([moved]) }) });
    const changed = discoveryCommitMessage(two, TZ);
    assert.equal(changed.split("\n")[0], "Discovery: update 1 collected listing");
    assert.match(changed, /^Updated:\n- trees-atlanta-tree-planting-in-grant-park-2026-11-21: startsAt, endsAt \(from trees-atlanta-calendar\)$/m);
    assert.match(changed, /^Not shown by their source this run \(removed if still missing next run\):\n- trees-atlanta-tree-planting-in-candler-park/m);
    assert.doesNotMatch(changed, /Automatic discovery:/, "no run link outside a workflow");

    const three = await run({ collected: two.collected, state: two.state, now: new Date("2026-11-17T15:00:00Z"), getter: pages({ [TREES_URL]: treesAtlantaCalendar([moved]) }) });
    assert.match(discoveryCommitMessage(three, TZ), /^Removed:\n- trees-atlanta-tree-planting-in-candler-park[^:]*: the source hasn't shown it since 2026-11-10$/m);
  });

  test("a source that wasn't read completely is named, and a health-only change says so", async () => {
    const result = await run({ getter: pages({ [TREES_URL]: failed(TREES_URL, "blocked", "access refused for @someone, see #12") }) });
    const message = discoveryCommitMessage(result, TZ);
    assert.equal(message.split("\n")[0], "Discovery: record source health (no listing changes)");
    assert.match(message, /^- trees-atlanta-calendar: blocked by the site \(access refused for @\u200b+someone, see #\u200b12\)$/m, "outside text can't mention people or link issues");
  });

  test("both bot workflows commit with the generated message", async () => {
    const { readFileSync } = await import("node:fs");
    for (const [file, script] of [["discovery.yml", "catalog:discover"], ["catalog-check.yml", "catalog:update"]]) {
      const yml = readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8");
      assert.match(yml, new RegExp(`npm run ${script} -- .*--commit-message "\\$RUNNER_TEMP/commit-message.txt"`), file);
      assert.match(yml, /git commit --quiet -F "\$RUNNER_TEMP\/commit-message\.txt"/, file);
      assert.doesNotMatch(yml, /git commit[^\n]* -m /, `${file} has no fixed commit message left`);
    }
  });
});
