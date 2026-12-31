import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOG } from "@/data/catalog";
import { EXCLUSIONS } from "@/data/catalog-exclusions";
import { ROBOTS_EXCEPTIONS } from "@/data/source-checks";
import { CHILDREN_NEED_ADULT, isAgeEligible, supervisionLabel } from "@/lib/age";
import { reviewItemCount } from "@/lib/automation/github-sync";
import { availabilityView } from "@/lib/availability";
import { catalogProblems } from "@/lib/catalog-rules";
import { getEvents } from "@/lib/events";
import { applyChecks, buildReport, detailsDue, handCheckDue, HAND_CHECK_DUE_DAYS, serializeStatus } from "@/lib/source-check/checks";
import { type FetchLike, type FetchOutcome, PoliteFetcher } from "@/lib/source-check/fetcher";
import { buildLinkReport, checkLinks, collectLinks } from "@/lib/source-check/links";
import { type SourceStatusFile, withSourceStatus } from "@/lib/source-status";
import type { Opportunity } from "@/lib/types";
import { makeEvent } from "./fixtures/opportunities";
import { RETIRED } from "./fixtures/retired-listings";

// Catalog maintenance milestone. All network access is mocked.

const EMPTY: SourceStatusFile = { listings: {} };
const find = (id: string): Opportunity => {
  const o = [...CATALOG, ...RETIRED].find((x) => x.id === id);
  assert.ok(o, id);
  return o;
};

describe("ended events", () => {
  // As on 2026-11-23: a discovered Keep Forsyth County Beautiful cleanup ended, and
  // the report said to remove it from catalog.ts, where it never was.
  const ended = { startsAt: "2026-11-23T18:00:00.000Z", endsAt: "2026-11-23T20:00:00.000Z" };
  const curated = makeEvent({ id: "curated-ended", ...ended });
  const collected = makeEvent({ id: "collected-ended", collectionMethod: "collected", ...ended });
  const { actions } = buildReport([curated, collected], EMPTY, EMPTY, [], new Date("2026-11-24T12:00:00Z"), withSourceStatus);
  const action = (id: string) => actions.find((a) => a.includes(`\`${id}\``));

  test("a curated event that ended is to be removed from catalog.ts", () => {
    assert.match(action(curated.id) ?? "", /ended 2026-11-23T20:00:00Z\. It's hidden on the site; remove it from catalog\.ts\.$/);
  });

  test("a discovered event that ended is left to the discovery run, not sent to catalog.ts", () => {
    const text = action(collected.id) ?? "";
    assert.match(text, /ended 2026-11-23T20:00:00Z\. It's hidden on the site; the next weekly discovery run removes it from src\/data\/collected\.json/);
    assert.doesNotMatch(text, /catalog\.ts/);
  });
});

describe("due for a hand check", () => {
  // Grant Park (Dec 5): "open", hand-checked 2026-10-19 → shown as current until Oct 26, 12:00 UTC.
  const grantPark = find("trees-atlanta-grant-park-planting-2026-12-05");
  // The catalog as it was in October, with the listings that have since ended.
  const report = (now: Date) => buildReport([...CATALOG, ...RETIRED], EMPTY, EMPTY, [], now, withSourceStatus);

  test(`lists hand-checked statuses that expire within ${HAND_CHECK_DUE_DAYS} days, with link, status and last confirmation`, () => {
    const now = new Date("2026-10-23T16:00:00Z");
    const due = report(now).due.find((d) => d.includes(grantPark.id));
    assert.ok(due, "Grant Park is due");
    assert.match(due, /"Sign-up open", last confirmed Monday, October 19, 2026/);
    assert.match(due, /from Monday, October 26, 2026 unless re-checked/);
    assert.ok(due.includes(grantPark.signup.url));
    assert.match(report(now).markdown, /### Due for a hand check \(openings within 3 days, details within 14\) \(\d+\)/);
  });

  test("warns two weeks before an ongoing role is hidden for stale details, not after", () => {
    // LifeLine's details are hand-checked only. As verified 2026-10-18, it's hidden from Jan 16, 2027.
    const lifeline = { ...find("lifeline-fulton-county-animal-services"), lastVerifiedAt: "2026-10-18" };
    const line = (now: string) => buildReport([lifeline], EMPTY, EMPTY, [], new Date(now), withSourceStatus).due.find((d) => d.includes(lifeline.id) && d.includes("details"));
    assert.equal(line("2026-12-20T12:00:00Z"), undefined, "more than two weeks out: nothing yet");
    const due = line("2027-01-05T12:00:00Z");
    assert.ok(due, "within two weeks: listed");
    assert.match(due, /details were last verified 2026-10-18/);
    assert.match(due, /hidden from Saturday, January 16, 2027 unless they're re-checked/);
    assert.ok(due.includes(lifeline.sourceUrl));
    assert.equal(detailsDue(lifeline, new Date("2027-01-20T12:00:00Z")), null, "already hidden: reported as hidden instead");
  });

  test("the details warning never applies to dated events or roles without a verification date", () => {
    assert.equal(detailsDue(grantPark, new Date("2026-11-10T12:00:00Z")), null);
    const role = find("focus-volunteer");
    assert.equal(detailsDue({ ...role, lastVerifiedAt: null }, new Date("2027-02-05T12:00:00Z")), null);
    // FOCUS was re-verified on 2026-11-14, so its clock runs to Feb 12, 2027.
    assert.equal(detailsDue(role, new Date("2027-02-01T12:00:00Z"))?.toISOString().slice(0, 10), "2027-02-12");
  });

  test("includes the official source link when it differs from the sign-up page", () => {
    // NFCC student pantry: "none-listed", hand-checked Oct 19 (ongoing, 14 days) → expires Nov 2.
    const due = report(new Date("2026-10-31T12:00:00Z")).due.find((d) => d.includes("nfcc-student-pantry-thrift"));
    assert.ok(due);
    assert.match(due, /"No openings listed"/);
    assert.ok(due.includes("https://nfcc.volunteerhub.com/vv2/lp/StudentVolunteering/"));
    assert.ok(due.includes("official source: https://nfcchelp.org/student-volunteer-opportunities/"));
  });

  test("not due yet, already stale, or ending before the status expires: not listed", () => {
    assert.equal(handCheckDue(grantPark, new Date("2026-10-22T11:00:00Z")), null, "more than 3 days ahead");
    assert.equal(handCheckDue(grantPark, new Date("2026-10-27T12:00:00Z")), null, "already stale (reported under Needs review)");
    // Open as of Oct 19 (stale after 7 days, on Oct 26), but the event ends at noon on Oct 24.
    const restoration = makeEvent({ id: "restoration", startsAt: "2026-10-24T13:00:00.000Z", endsAt: "2026-10-24T16:00:00.000Z" });
    assert.equal(restoration.availability.checkedAt, "2026-10-19");
    assert.equal(handCheckDue(restoration, new Date("2026-10-23T16:00:00Z")), null, "ends Oct 24, before Oct 26");
  });

  test("unverified, unconfirmed and automatically checked statuses are never due", () => {
    const now = new Date("2026-10-23T16:00:00Z");
    const due = report(now).due.join("\n");
    assert.ok(!due.includes("furkids-cat-shelter-caretaker"), "unverified");
    assert.ok(!due.includes("meals-by-grace"), "availability checked automatically");
    // Fulton's waitlist is phrase-checked automatically, so it isn't due even close to expiry.
    assert.ok(!report(new Date("2026-11-16T12:00:00Z")).due.join("\n").includes("fulton-county-library-volunteer"));
    const unconfirmed = withSourceStatus(grantPark, {
      unconfirmed: { status: "open", since: "2026-10-22T10:00:00Z", reason: "the page didn't say." },
    });
    assert.equal(handCheckDue(unconfirmed, now), null);
  });

  test("a due check only reports: statuses and the status file don't change", () => {
    const now = new Date("2026-10-23T16:00:00Z");
    assert.ok(report(now).due.length > 0);
    assert.equal(serializeStatus(applyChecks(CATALOG, EMPTY, [], now, withSourceStatus)), serializeStatus(EMPTY));
    assert.equal(availabilityView(grantPark, now).status, "open");
  });

  test("due checks keep the review issue open", () => {
    assert.equal(reviewItemCount({ actions: 0, due: 2 }), 2);
    assert.equal(reviewItemCount({ actions: 1 }), 1, "older summaries without `due`");
  });
});

describe("link check uses the polite fetcher and source rules", () => {
  const ROBOTS_VOLUNTEERHUB = "User-Agent: *\nAllow: /Ics/\nAllow: /events\nDisallow: /\n";
  const nfcc = find("nfcc-student-pantry-thrift");
  // The listing has no photo anymore (2026-12-22); this one stands in for a photo robots.txt disallows.
  const mbg = {
    ...find("meals-by-grace-sunday-delivery"),
    image: { url: "https://mealsbygrace.org/images/new/volunteer1.jpg", alt: "", credit: "Meals by Grace", sourceUrl: "https://mealsbygrace.org/Volunteer.aspx" },
  };

  function mockFetcher(routes: Record<string, { status: number; type?: string; location?: string }>) {
    const calls: string[] = [];
    const impl: FetchLike = async (url) => {
      calls.push(url);
      const r = routes[url];
      if (!r) return new Response("", { status: 404 });
      const headers: Record<string, string> = { "content-type": r.type ?? "text/html" };
      if (r.location) headers.location = r.location;
      return new Response(r.status >= 300 && r.status < 400 ? "" : r.type === "text/plain" ? ROBOTS_VOLUNTEERHUB : "<p>ok</p>", { status: r.status, headers });
    };
    const fetcher = new PoliteFetcher({ fetch: impl, userAgent: "VolunLocateBot/1.0", sleep: async () => {}, robotsExceptions: ROBOTS_EXCEPTIONS });
    return { fetcher, calls };
  }

  test("robots.txt and the Meals by Grace exception decide what's requested; nothing is hard-coded", async () => {
    const { fetcher, calls } = mockFetcher({
      "https://nfcc.volunteerhub.com/robots.txt": { status: 200, type: "text/plain" },
      "https://nfcchelp.org/student-volunteer-opportunities/": { status: 200 },
      [nfcc.image!.url]: { status: 200, type: "image/png" },
      [nfcc.image!.sourceUrl]: { status: 200 },
      "https://mealsbygrace.org/robots.txt": { status: 302, location: "http://" },
      "https://mealsbygrace.org/Calendar.aspx": { status: 200 },
    });
    const report = await checkLinks([nfcc, mbg], fetcher);
    assert.deepEqual(report.errors, []);
    // VolunteerHub's /vv2/ and every Meals by Grace page except the calendar are skipped, never requested.
    for (const url of [nfcc.signup.url, mbg.sourceUrl, mbg.image!.url]) {
      assert.ok(report.skipped.some((s) => s.startsWith(url)), url);
      assert.ok(!calls.includes(url), `${url} must not be requested`);
    }
    assert.ok(report.ok.includes("https://mealsbygrace.org/Calendar.aspx"));
    assert.ok(report.ok.includes(nfcc.image!.url));
  });

  test("the weekly report lists broken links apart from ones that couldn't be checked", () => {
    const now = new Date("2026-12-24T09:40:12.345Z");
    const text = buildLinkReport({ ok: ["https://a.test/"], skipped: ["https://b.test/: robots.txt"], warnings: ["https://c.test/: blocked"], errors: ["https://d.test/: HTTP 404 (used by x signup)"] }, now);
    assert.match(text, /^## Link check, 2026-12-24T09:40:12Z\n/);
    assert.match(text, /1 of 4 links work; 1 broken; 2 couldn't be checked\./);
    const [broken, unchecked] = text.split("### Couldn't check (2)");
    assert.match(broken, /### Broken \(1\)\n\n- https:\/\/d\.test\/: HTTP 404 \(used by x signup\)/);
    assert.doesNotMatch(broken, /[bc]\.test/);
    assert.match(unchecked, /c\.test[\s\S]*b\.test/);
    assert.match(buildLinkReport({ ok: ["https://a.test/"], skipped: [], warnings: [], errors: [] }, now), /### Broken \(0\)\n\n_None\._/);
  });

  test("broken links are errors; blocked pages are warnings, not evidence of breakage", async () => {
    const outcome = (url: string): FetchOutcome => {
      const fail = (kind: "http-error" | "blocked" | "malformed" | "rate-limited", status: number, message: string): FetchOutcome => ({
        ok: false, url, kind, status, message, redirects: [],
      });
      if (url.includes("404")) return fail("http-error", 404, "HTTP 404");
      if (url.includes("blocked")) return fail("blocked", 403, "access refused (HTTP 403)");
      if (url.includes("notimage")) return fail("malformed", 200, 'expected an image, got "text/html"');
      return { ok: true, url, finalUrl: url, status: 200, redirects: [], text: "" };
    };
    const listing = {
      ...nfcc,
      signup: { ...nfcc.signup, url: "https://a.test/404" },
      sourceUrl: "https://a.test/blocked",
      image: { ...nfcc.image!, url: "https://a.test/notimage.jpg", sourceUrl: "https://a.test/blocked" },
    };
    const expects: string[] = [];
    const report = await checkLinks([listing], {
      get: async (url, opts) => {
        expects.push(`${url}:${opts?.expect}`);
        return outcome(url);
      },
    });
    assert.equal(report.errors.length, 2);
    assert.ok(report.errors.some((e) => e.includes("HTTP 404")));
    assert.ok(report.errors.some((e) => e.includes("expected an image")));
    assert.equal(report.warnings.length, 1, "the shared blocked URL is checked once");
    assert.ok(expects.includes("https://a.test/notimage.jpg:image"), "image URLs are checked as images");
    assert.equal(collectLinks([listing]).size, 3);
  });

  test("the fetcher's image mode requires an image type and doesn't read the body", async () => {
    const impl: FetchLike = async (url) =>
      url.endsWith("robots.txt")
        ? new Response("", { status: 404 })
        : new Response("x", { status: 200, headers: { "content-type": url.endsWith(".jpg") ? "image/jpeg" : "text/html" } });
    const f = new PoliteFetcher({ fetch: impl, userAgent: "VolunLocateBot/1.0", sleep: async () => {} });
    const img = await f.get("https://a.test/photo.jpg", { expect: "image" });
    assert.ok(img.ok && img.text === "");
    const page = await f.get("https://a.test/page", { expect: "image" });
    assert.equal(!page.ok && page.kind, "malformed");
  });

  test("an anti-bot page served in place of a photo is 'blocked', not a broken image", async () => {
    // As lifelineanimal.org did on 2026-11-15: the photo loads in a browser, but the checker gets a challenge.
    const impl: FetchLike = async (url) =>
      url.endsWith("robots.txt")
        ? new Response("", { status: 404 })
        : new Response("<html><head><title>Just a moment...</title></head><body></body></html>", { status: 200, headers: { "content-type": "text/html; charset=UTF-8" } });
    const f = new PoliteFetcher({ fetch: impl, userAgent: "VolunLocateBot/1.0", sleep: async () => {} });
    const photo = await f.get("https://a.test/photo.jpg", { expect: "image" });
    assert.deepEqual([!photo.ok && photo.kind, !photo.ok && photo.message], ["blocked", "anti-bot challenge page"]);
  });
});

describe("adult supervision without an age cutoff", () => {
  test("only the three listings whose sources say so, and never alongside a precise age rule", () => {
    const flagged = [...CATALOG, ...RETIRED].filter((o) => o.childrenNeedAdult).map((o) => o.id).sort();
    assert.deepEqual(flagged, [
      "dunwoody-nature-center-second-saturday-2026-12-12",
      "meals-by-grace-pantry",
      "sweep-the-hooch-2027",
    ]);
    for (const id of flagged) {
      const o = find(id);
      assert.equal(o.guardianRequiredUnder, null, id);
      assert.match(o.ageNote ?? "", /adult|parent/i, id);
      assert.equal(supervisionLabel(o), CHILDREN_NEED_ADULT, id);
    }
  });

  test("precise guardian ages still win, and listings without a rule show nothing", () => {
    assert.equal(supervisionLabel(find("trees-atlanta-grant-park-planting-2026-12-05")), "Under 16 needs a parent");
    assert.equal(supervisionLabel({ guardianRequiredUnder: 18, childrenNeedAdult: true }), "Under 18 needs a parent");
    assert.equal(supervisionLabel(find("focus-volunteer")), null);
  });

  test("the age filter is unchanged by the label", () => {
    const dunwoody = find("dunwoody-nature-center-second-saturday-2026-12-12");
    assert.equal(isAgeEligible(dunwoody, 8), true);
    const sweep = find("sweep-the-hooch-2027");
    assert.equal(isAgeEligible(sweep, 9), false);
    const withoutLabel: Opportunity = { ...sweep, childrenNeedAdult: false };
    assert.equal(isAgeEligible(withoutLabel, 12), isAgeEligible(sweep, 12));
  });

  test("catalog rules reject a listing with both rules, or without the source wording", () => {
    const base = find("dunwoody-nature-center-second-saturday-2026-12-12");
    assert.equal(catalogProblems([{ ...base, guardianRequiredUnder: 16 }]).length, 1);
    assert.equal(catalogProblems([{ ...base, ageNote: null }]).length, 1);
    assert.deepEqual(catalogProblems([base]), []);
  });
});

describe("service area", () => {
  test("the Hunger Action Center (31 miles) is excluded under the documented 29–39 mile rule", () => {
    assert.ok(!getEvents().some((o) => o.id === "acfb-hunger-action-center"));
    const exclusion = EXCLUSIONS.find((e) => e.name.includes("Hunger Action Center"));
    assert.ok(exclusion);
    assert.match(exclusion.reason, /29–39 miles from Alpharetta/);
    assert.equal(getEvents().filter((o) => o.organizer === "Atlanta Community Food Bank").length, 2);
  });
});
