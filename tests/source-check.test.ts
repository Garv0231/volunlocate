import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CATALOG } from "@/data/catalog";
import { MANUAL_DETAILS, manualAvailabilityReason, MEALS_BY_GRACE_CALENDAR, PHRASE_CHECKS, type PhraseCheck } from "@/data/source-checks";
import { availabilityView, checkedDate } from "@/lib/availability";
import { availabilityProblems } from "@/lib/catalog-rules";
import {
  applyChecks,
  buildReport,
  catalogCommitMessage,
  evaluatePhraseCheck,
  evaluateTreesAtlanta,
  type ListingCheck,
  runChecks,
  serializeStatus,
  treesAtlantaWhen,
} from "@/lib/source-check/checks";
import { type FetchLike, type FetchOutcome, looksLikeChallenge, PoliteFetcher } from "@/lib/source-check/fetcher";
import { isPathAllowed, parseRobots } from "@/lib/source-check/robots";
import { containsPhrase, htmlToText } from "@/lib/source-check/text";
import { type SourceStatusFile, withSourceStatus } from "@/lib/source-status";
import type { Opportunity } from "@/lib/types";
import { OCTOBER_CATALOG } from "./fixtures/october-catalog";
import { makeEvent } from "./fixtures/opportunities";

// All network access is mocked: these tests never touch a real website.

const UA = "VolunLocateBot/1.0 (test)";
const OCT_21 = new Date("2026-10-21T10:00:00Z");
const EMPTY: SourceStatusFile = { listings: {} };

function listing(id: string): Opportunity {
  const o = CATALOG.find((x) => x.id === id);
  assert.ok(o, id);
  return o;
}

type Reply = { status: number; body?: string; headers?: Record<string, string> } | Error;

/** A fake fetch serving canned replies per URL (a list is used in order, for retries). */
function mockFetch(routes: Record<string, Reply | Reply[]>) {
  const calls: string[] = [];
  const queues = new Map(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));
  const impl: FetchLike = async (url) => {
    calls.push(url);
    const queue = queues.get(url);
    const reply = queue && (queue.length > 1 ? queue.shift()! : queue[0]);
    if (!reply) return new Response("not found", { status: 404, headers: { "content-type": "text/html" } });
    if (reply instanceof Error) throw reply;
    return new Response(reply.body ?? "", {
      status: reply.status,
      headers: { "content-type": "text/html; charset=utf-8", ...reply.headers },
    });
  };
  return { impl, calls };
}

function fetcher(routes: Record<string, Reply | Reply[]>) {
  const { impl, calls } = mockFetch(routes);
  const sleeps: number[] = [];
  let clock = 0;
  const f = new PoliteFetcher({
    fetch: impl,
    userAgent: UA,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    clock: () => clock,
  });
  return { f, calls, sleeps };
}

const page = (html: string): Extract<FetchOutcome, { ok: true }> => ({
  ok: true,
  url: "https://example.test/p",
  finalUrl: "https://example.test/p",
  status: 200,
  redirects: [],
  text: html,
});
const failure = (kind: "network" | "blocked" | "timeout"): FetchOutcome => ({
  ok: false,
  url: "https://example.test/p",
  kind,
  status: null,
  message: kind,
  redirects: [],
});

describe("robots.txt", () => {
  const VOLUNTEERHUB = "User-Agent: *\nAllow: /Ics/\nAllow: /events\nAllow: /Signin.aspx\nDisallow: /\n";

  test("VolunteerHub's rules allow only the listed paths", () => {
    const rules = parseRobots(VOLUNTEERHUB, "VolunLocateBot");
    assert.equal(isPathAllowed(rules, "/events"), true);
    assert.equal(isPathAllowed(rules, "/vv2/lp/StudentVolunteering/"), false);
  });

  test("the most specific group wins, then the longest rule, with Allow winning ties", () => {
    const text = "User-agent: *\nDisallow: /\n\nUser-agent: volunlocatebot\nDisallow: /private\nAllow: /private/ok\nCrawl-delay: 10\n";
    const rules = parseRobots(text, "VolunLocateBot");
    assert.equal(isPathAllowed(rules, "/public"), true);
    assert.equal(isPathAllowed(rules, "/private/x"), false);
    assert.equal(isPathAllowed(rules, "/private/ok/page"), true);
    assert.equal(rules.crawlDelay, 10);
    const tie = parseRobots("User-agent: *\nDisallow: /a\nAllow: /a\n", "x");
    assert.equal(isPathAllowed(tie, "/a"), true);
  });

  test("wildcards, end anchors, comments and an empty Disallow", () => {
    const rules = parseRobots("User-agent: * # all\nDisallow: /*?s=\nDisallow: /*.pdf$\n", "x");
    assert.equal(isPathAllowed(rules, "/page?s=term"), false);
    assert.equal(isPathAllowed(rules, "/file.pdf"), false);
    assert.equal(isPathAllowed(rules, "/file.pdf?x=1"), true);
    assert.equal(isPathAllowed(parseRobots("User-agent: *\nDisallow:\n", "x"), "/anything"), true);
  });
});

describe("polite fetcher (mocked network)", () => {
  const ROBOTS_OK = { status: 200, body: "User-agent: *\nDisallow: /private\n", headers: { "content-type": "text/plain" } };

  test("fetches an allowed page and returns its text", async () => {
    const { f } = fetcher({
      "https://a.test/robots.txt": ROBOTS_OK,
      "https://a.test/page": { status: 200, body: "<p>Hello</p>" },
    });
    const out = await f.get("https://a.test/page");
    assert.ok(out.ok);
    assert.equal(out.text, "<p>Hello</p>");
  });

  test("never requests a page robots.txt disallows", async () => {
    const { f, calls } = fetcher({ "https://a.test/robots.txt": ROBOTS_OK });
    const out = await f.get("https://a.test/private/shifts");
    assert.equal(out.ok, false);
    assert.equal(!out.ok && out.kind, "robots-disallowed");
    assert.deepEqual(calls, ["https://a.test/robots.txt"]);
  });

  test("a missing robots.txt allows crawling; an unreachable one doesn't", async () => {
    const missing = fetcher({ "https://a.test/page": { status: 200, body: "ok" } });
    assert.equal((await missing.f.get("https://a.test/page")).ok, true);

    const down = fetcher({ "https://a.test/robots.txt": { status: 500 } });
    const out = await down.f.get("https://a.test/page");
    assert.equal(!out.ok && out.kind, "robots-disallowed");

    // mealsbygrace.org: every unknown path, robots.txt included, redirects to "http://".
    const broken = fetcher({ "https://a.test/robots.txt": { status: 302, headers: { location: "http://" } } });
    const out2 = await broken.f.get("https://a.test/Calendar.aspx");
    assert.equal(!out2.ok && out2.kind, "robots-disallowed");
    assert.deepEqual(broken.calls, ["https://a.test/robots.txt"]);
  });

  test("anti-bot challenge pages and 403s are reported as blocked, not as content", async () => {
    const { f } = fetcher({
      "https://a.test/robots.txt": ROBOTS_OK,
      "https://a.test/challenge": {
        status: 200,
        body: "<title>Bot Verification</title><p>Verifying that you are not a robot...</p>",
      },
      "https://a.test/forbidden": { status: 403, body: "no" },
    });
    const challenge = await f.get("https://a.test/challenge");
    assert.equal(!challenge.ok && challenge.kind, "blocked");
    const forbidden = await f.get("https://a.test/forbidden");
    assert.equal(!forbidden.ok && forbidden.kind, "blocked");
  });

  test("ordinary pages that load Cloudflare scripts or reCAPTCHA aren't mistaken for challenges", () => {
    assert.equal(looksLikeChallenge('<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script><h1>Volunteer</h1>'), false);
    assert.equal(looksLikeChallenge('<div class="g-recaptcha" data-sitekey="x"></div>'), false);
    assert.equal(looksLikeChallenge("<title>Just a moment...</title>"), true);
    // The interstitial chattnaturecenter.org served on 2026-11-15 (HTTP 200, no captcha markup).
    assert.equal(looksLikeChallenge("<html><head><title>One moment, please...</title></head><body><p>Please wait while your request is being verified...</p></body></html>"), true);
    assert.equal(looksLikeChallenge("<title>Volunteer</title><p>One moment, please: our volunteer form is loading.</p>"), false);
  });

  test("retries a 503 once, then reports the error", async () => {
    const recovers = fetcher({
      "https://a.test/robots.txt": ROBOTS_OK,
      "https://a.test/p": [{ status: 503 }, { status: 200, body: "back" }],
    });
    const ok = await recovers.f.get("https://a.test/p");
    assert.equal(ok.ok, true);

    const down = fetcher({ "https://a.test/robots.txt": ROBOTS_OK, "https://a.test/p": { status: 503 } });
    const out = await down.f.get("https://a.test/p");
    assert.equal(!out.ok && out.kind, "http-error");
    assert.equal(down.calls.filter((c) => c.endsWith("/p")).length, 2, "exactly one retry");
  });

  test("network errors and timeouts are failures, never content", async () => {
    const timeout = new Error("timed out");
    timeout.name = "TimeoutError";
    const { f } = fetcher({
      "https://a.test/robots.txt": ROBOTS_OK,
      "https://a.test/net": new Error("ECONNRESET"),
      "https://a.test/slow": timeout,
    });
    const net = await f.get("https://a.test/net");
    assert.equal(!net.ok && net.kind, "network");
    const slow = await f.get("https://a.test/slow");
    assert.equal(!slow.ok && slow.kind, "timeout");
  });

  test("redirects are followed with robots.txt checked at each hop; https downgrades are refused", async () => {
    const { f } = fetcher({
      "https://a.test/robots.txt": ROBOTS_OK,
      "https://a.test/old": { status: 301, headers: { location: "/new" } },
      "https://a.test/new": { status: 200, body: "moved" },
      "https://a.test/sneaky": { status: 302, headers: { location: "/private/x" } },
      "https://a.test/insecure": { status: 302, headers: { location: "http://a.test/new" } },
    });
    const moved = await f.get("https://a.test/old");
    assert.ok(moved.ok);
    assert.equal(moved.finalUrl, "https://a.test/new");
    const sneaky = await f.get("https://a.test/sneaky");
    assert.equal(!sneaky.ok && sneaky.kind, "robots-disallowed");
    const insecure = await f.get("https://a.test/insecure");
    assert.equal(!insecure.ok && insecure.kind, "redirect-error");
  });

  test("malformed responses: wrong content type, empty body, oversized", async () => {
    const { f } = fetcher({
      "https://a.test/robots.txt": ROBOTS_OK,
      "https://a.test/json": { status: 200, body: "{}", headers: { "content-type": "application/json" } },
      "https://a.test/empty": { status: 200, body: "   " },
      "https://a.test/huge": { status: 200, body: "x", headers: { "content-length": "999999999" } },
    });
    for (const path of ["json", "empty", "huge"]) {
      const out = await f.get(`https://a.test/${path}`);
      assert.equal(!out.ok && out.kind, "malformed", path);
    }
  });

  test("waits between requests to the same site, honoring Crawl-delay", async () => {
    const { f, sleeps } = fetcher({
      "https://a.test/robots.txt": { status: 200, body: "User-agent: *\nCrawl-delay: 10\n", headers: { "content-type": "text/plain" } },
      "https://a.test/1": { status: 200, body: "one" },
      "https://a.test/2": { status: 200, body: "two" },
    });
    await f.get("https://a.test/1");
    await f.get("https://a.test/2");
    assert.deepEqual(sleeps, [10_000]);
  });
});

describe("page evidence", () => {
  const FULTON: PhraseCheck = PHRASE_CHECKS.find((c) => c.listingIds.includes("fulton-county-library-volunteer"))!;
  const FULTON_PAGE = `<p>Volunteer projects are assigned after orientation.</p><p>Adults- scroll down … and Youth&#8211; download the PDF application</p>
    <p>DUE TO THE VOLUME OF INTEREST, THERE IS A WAITLIST FOR MOST LOCATIONS BUT WE ARE ALWAYS ACCEPTING APPLICATIONS.</p>`;

  test("text matching ignores markup, entities, case, dashes and whitespace", () => {
    const text = htmlToText("<p>Students&nbsp;age <b>16</b>\n and up&rsquo;s</p><script>ignore()</script>");
    assert.ok(containsPhrase(text, "students age 16 and up's"));
    assert.ok(!text.includes("ignore"));
  });

  test("a page showing every phrase confirms details and the stated availability", () => {
    const [result] = evaluatePhraseCheck(FULTON, page(FULTON_PAGE), CATALOG);
    assert.equal(result.outcome, "checked");
    assert.ok(result.outcome === "checked");
    assert.equal(result.detailsConfirmed, true);
    assert.equal(result.availabilityConfirmed, "waitlist");
    assert.deepEqual(result.missing, []);
  });

  test("missing availability wording is a review item, not a new status", () => {
    const changed = FULTON_PAGE.replace("THERE IS A WAITLIST FOR MOST LOCATIONS", "Volunteer slots are open now");
    const [result] = evaluatePhraseCheck(FULTON, page(changed), CATALOG);
    assert.ok(result.outcome === "checked");
    assert.equal(result.availabilityConfirmed, null, "never guesses 'open' from changed wording");
    assert.equal(result.detailsConfirmed, true);
    assert.deepEqual(result.missing, ["there is a waitlist for most locations"]);
  });

  test("missing availability wording marks the status unconfirmed (not changed), and only for that status", () => {
    const changed = FULTON_PAGE.replace("THERE IS A WAITLIST FOR MOST LOCATIONS", "Volunteer slots are open now");
    const results = evaluatePhraseCheck(FULTON, page(changed), CATALOG);
    const [result] = results;
    assert.ok(result.outcome === "checked");
    assert.match(result.availabilityUnsupported ?? "", /no longer showed the wording/);
    const at = new Date("2026-10-23T14:00:00Z");
    const next = applyChecks(CATALOG, EMPTY, results, at, withSourceStatus);
    const library = listing("fulton-county-library-volunteer");
    assert.deepEqual(next.listings[library.id], {
      unconfirmed: { status: "waitlist", since: "2026-10-23T14:00:00Z", reason: result.availabilityUnsupported },
    });
    const shown = withSourceStatus(library, next.listings[library.id]);
    assert.equal(shown.availability.status, "waitlist");
    assert.equal(availabilityView(shown, at).status, "unverified");
    // The same wording confirmed again clears the marker at once.
    const again = applyChecks(CATALOG, next, evaluatePhraseCheck(FULTON, page(FULTON_PAGE), CATALOG), new Date("2026-10-24T14:00:00Z"), withSourceStatus);
    assert.deepEqual(again.listings[library.id], { availability: { status: "waitlist", confirmedAt: "2026-10-24T14:00:00Z" } });
    // A failed request leaves the marker alone.
    const failed = applyChecks(CATALOG, next, evaluatePhraseCheck(FULTON, failure("network"), CATALOG), new Date("2026-10-24T14:00:00Z"), withSourceStatus);
    assert.deepEqual(failed, next);
  });

  test("a check can't confirm a status the catalog doesn't have", () => {
    const edited = CATALOG.map((o) =>
      o.id === "fulton-county-library-volunteer" ? { ...o, availability: { ...o.availability, status: "open" as const } } : o,
    );
    const [result] = evaluatePhraseCheck(FULTON, page(FULTON_PAGE), edited);
    assert.ok(result.outcome === "checked");
    assert.equal(result.availabilityConfirmed, null);
    assert.match(result.missing[0], /catalog says "open"/);
  });

  test("a failed request is reported as failed for every listing on that page", () => {
    const nfcc = PHRASE_CHECKS.find((c) => c.listingIds.length === 3)!;
    const results = evaluatePhraseCheck(nfcc, failure("blocked"), CATALOG);
    assert.equal(results.length, 3);
    assert.ok(results.every((r) => r.outcome === "failed" && r.kind === "blocked"));
  });

  // 9 AM to noon Eastern on Sat Nov 7.
  const grantPark = makeEvent({
    title: "Tree Planting in Grant Park",
    startsAt: "2026-11-07T14:00:00.000Z",
    endsAt: "2026-11-07T17:00:00.000Z",
    sourceUrl: "https://www.treesatlanta.org/get-involved/events/tree-planting-in-grant-park-x",
  });
  const header = (when: string) => `<h1>Tree Planting in Grant Park</h1><p>Sat ${when} | 9am-12pm | Grant Park</p>`;

  test("Trees Atlanta: title and zero-padded date/time on the event page confirm the details", () => {
    assert.equal(treesAtlantaWhen(grantPark).label, "Sat Nov 07 | 9am-12pm");
    const result = evaluateTreesAtlanta(grantPark, page(header("Nov 07")));
    assert.ok(result.outcome === "checked");
    assert.equal(result.detailsConfirmed, true);
    assert.equal(result.availabilityConfirmed, null, "spots aren't readable, so availability is never confirmed");
  });

  test("Trees Atlanta: a moved date or a cancellation needs review", () => {
    const moved = evaluateTreesAtlanta(grantPark, page(header("Nov 14")));
    assert.ok(moved.outcome === "checked");
    assert.equal(moved.detailsConfirmed, false);
    assert.match(moved.missing[0], /date and time "Sat Nov 07 \| 9am-12pm"/);
    const cancelled = evaluateTreesAtlanta(grantPark, page(`${header("Nov 07")}<p>This project has been CANCELLED.</p>`));
    assert.ok(cancelled.outcome === "checked");
    assert.deepEqual(cancelled.missing, ["page mentions a cancellation"]);
  });
});

describe("applying results", () => {
  const library = listing("fulton-county-library-volunteer");
  const checked = (overrides: Partial<Extract<ListingCheck, { outcome: "checked" }>> = {}): ListingCheck => ({
    listingId: library.id,
    source: "test page",
    url: library.sourceUrl,
    outcome: "checked",
    detailsConfirmed: true,
    availabilityConfirmed: "waitlist",
    missing: [],
    redirectedTo: null,
    ...overrides,
  });
  const LATER = new Date("2026-11-05T10:00:00Z"); // 17 days after the hand check on Oct 19

  test("recent hand checks aren't rewritten, so daily runs don't churn", () => {
    const next = applyChecks(CATALOG, EMPTY, [checked()], OCT_21, withSourceStatus);
    assert.deepEqual(next, EMPTY);
  });

  test("an older confirmation is refreshed with an ISO 8601 UTC timestamp", () => {
    const next = applyChecks(CATALOG, EMPTY, [checked()], LATER, withSourceStatus);
    assert.deepEqual(next.listings[library.id], {
      availability: { status: "waitlist", confirmedAt: "2026-11-05T10:00:00Z" },
    });
    const shown = withSourceStatus(library, next.listings[library.id]);
    assert.equal(shown.availability.checkedAt, "2026-11-05T10:00:00Z");
    assert.equal(shown.availability.status, "waitlist", "the status itself is never changed");
    assert.deepEqual(availabilityProblems(shown), []);
  });

  test("repeated runs with the same evidence produce byte-identical output", () => {
    const first = applyChecks(CATALOG, EMPTY, [checked()], LATER, withSourceStatus);
    const second = applyChecks(CATALOG, first, [checked()], new Date("2026-11-05T22:00:00Z"), withSourceStatus);
    assert.equal(serializeStatus(second), serializeStatus(first));
  });

  test("failed checks and missing evidence never change anything", () => {
    const previous: SourceStatusFile = {
      listings: { [library.id]: { availability: { status: "waitlist", confirmedAt: "2026-10-25T10:00:00Z" } } },
    };
    const failed: ListingCheck = {
      listingId: library.id,
      source: "test page",
      url: library.sourceUrl,
      outcome: "failed",
      kind: "network",
      message: "network error",
    };
    const unsure = checked({ availabilityConfirmed: null, detailsConfirmed: false, missing: ["phrase"] });
    for (const c of [failed, unsure]) {
      const next = applyChecks(CATALOG, previous, [c], new Date("2026-12-01T10:00:00Z"), withSourceStatus);
      assert.deepEqual(next, previous);
    }
  });

  test("entries for removed listings and for a status changed by hand are dropped", () => {
    const previous: SourceStatusFile = {
      listings: {
        "removed-listing": { detailsVerifiedAt: "2026-10-20T10:00:00Z" },
        [library.id]: { availability: { status: "not-yet-open", confirmedAt: "2026-10-20T10:00:00Z" } },
      },
    };
    assert.deepEqual(applyChecks(CATALOG, previous, [], OCT_21, withSourceStatus), EMPTY);
  });

  test("an automated confirmation for a different status is ignored on the site", () => {
    const shown = withSourceStatus(library, { availability: { status: "open", confirmedAt: "2026-12-01T00:00:00Z" } });
    assert.equal(shown, library);
    const unverified = listing("furkids-cat-shelter-caretaker");
    assert.equal(withSourceStatus(unverified, { availability: { status: "unverified", confirmedAt: "2026-12-01T00:00:00Z" } }), unverified);
  });

  test("an older automated timestamp never moves a newer hand check backwards", () => {
    const shown = withSourceStatus(library, {
      detailsVerifiedAt: "2026-01-01T00:00:00Z",
      availability: { status: "waitlist", confirmedAt: "2026-01-01T00:00:00Z" },
    });
    assert.equal(shown, library);
  });

  test("without fresh confirmation a status goes stale and shows as unconfirmed", () => {
    const view = availabilityView(library, new Date("2026-11-25T12:00:00Z"));
    assert.equal(view.status, "unverified");
    assert.equal(view.outdated, true);
  });

  test("check timestamps accept hand-entered dates and ISO 8601 UTC", () => {
    assert.equal(checkedDate("2026-10-19").toISOString(), "2026-10-19T12:00:00.000Z");
    assert.equal(checkedDate("2026-10-21T03:04:05Z").toISOString(), "2026-10-21T03:04:05.000Z");
    const bad = { ...library, availability: { ...library.availability, checkedAt: "Oct 21" } };
    assert.equal(availabilityProblems(bad).length, 1);
  });
});

describe("full run with a mocked network", () => {
  test("shared pages are fetched once, ended events are skipped, failures change nothing", async () => {
    const requested: string[] = [];
    const getter = {
      async get(url: string): Promise<FetchOutcome> {
        requested.push(url);
        return url.includes("treesatlanta") ? failure("timeout") : failure("network");
      },
    };
    const treesAtlantaEvent = (id: string, startsAt: string, endsAt: string) => {
      const url = `https://www.treesatlanta.org/get-involved/events/${id}`;
      return makeEvent({ id, startsAt, endsAt, sourceUrl: url, signup: { ...makeEvent().signup, url } });
    };
    // Both "open" as of Oct 19 (BASE): one ended Oct 24, the other is on Nov 21.
    const ended = treesAtlantaEvent("ended-restoration", "2026-10-24T13:00:00.000Z", "2026-10-24T16:00:00.000Z");
    const upcoming = treesAtlantaEvent("upcoming-planting", "2026-11-21T14:00:00.000Z", "2026-11-21T17:00:00.000Z");
    const catalog = [...CATALOG, ended, upcoming];
    const afterOct24 = new Date("2026-10-27T13:00:00Z");
    const checks = await runChecks(catalog, getter, afterOct24);
    assert.equal(new Set(requested).size, requested.length, "each page fetched once");
    assert.ok(!requested.includes(ended.sourceUrl), "the Oct 24 event has ended and isn't fetched");
    assert.ok(requested.includes(upcoming.sourceUrl));
    assert.ok(checks.every((c) => c.outcome === "failed"));

    const next = applyChecks(catalog, EMPTY, checks, afterOct24, withSourceStatus);
    assert.deepEqual(next, EMPTY);
    const report = buildReport(catalog, EMPTY, next, checks, afterOct24, withSourceStatus);
    assert.ok(report.warnings.length >= checks.length);
    assert.ok(report.warnings.every((w) => w.includes("Nothing was changed")));
    assert.ok(report.actions.some((a) => a.includes("`ended-restoration`") && a.includes("ended")));
    assert.ok(
      report.actions.some((a) => a.includes("`upcoming-planting`") && a.includes("Openings not confirmed")),
      "Trees Atlanta spot counts from Oct 19 are stale after 7 days",
    );
    assert.match(report.markdown, /Checked 0 of \d+ official pages successfully/);
  });

  test("a redirected source is a warning, and a confirmed run is reported as confirmed", async () => {
    const fulton = PHRASE_CHECKS.find((c) => c.listingIds.includes("fulton-county-library-volunteer"))!;
    const html = `${fulton.details.join(". ")}. ${fulton.availability!.phrases.join(". ")}.`;
    const moved: FetchOutcome = { ...page(html), url: fulton.url, finalUrl: `${fulton.url}new/` };
    const checks = evaluatePhraseCheck(fulton, moved, CATALOG);
    const report = buildReport(CATALOG, EMPTY, EMPTY, checks, OCT_21, withSourceStatus);
    assert.ok(report.warnings.some((w) => w.includes("now redirects to")));
    assert.ok(report.confirmed.some((c) => c.includes("availability (waitlist) confirmed")));
  });
});

describe("check coverage", () => {
  test("every listing has an availability check or a documented reason it's checked by hand", () => {
    const automatic = new Set([
      ...PHRASE_CHECKS.filter((c) => c.availability).flatMap((c) => c.listingIds),
      ...MEALS_BY_GRACE_CALENDAR.listings.map((l) => l.listingId),
    ]);
    for (const o of CATALOG) {
      assert.ok(automatic.has(o.id) || manualAvailabilityReason(o.signup.url), `${o.id} has no availability check plan`);
    }
  });

  test("phrase checks point at existing listings and use each listing's own source page", () => {
    for (const check of PHRASE_CHECKS) {
      for (const id of check.listingIds) {
        assert.equal(listing(id).sourceUrl, check.url, id);
      }
      if (check.availability) {
        for (const id of check.listingIds) assert.equal(listing(id).availability.status, check.availability.status, id);
      }
    }
  });

  test("the committed source-status file is in canonical form", async () => {
    const { readFileSync } = await import("node:fs");
    // Git stores this file with LF endings (.gitattributes: eol=lf), but a Windows
    // working copy written before that rule existed can still hold CRLF. What's
    // committed is what matters, so compare with line endings normalized.
    const text = readFileSync(new URL("../src/data/source-status.json", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    assert.equal(serializeStatus(JSON.parse(text) as SourceStatusFile), text);
  });
});

describe("catalog review cleanup (2026-11-08)", () => {
  const NOV_8 = new Date("2026-11-08T17:00:00Z");

  test("FOCUS details are checked by hand, with the reason in the report", () => {
    assert.ok(!PHRASE_CHECKS.some((c) => c.listingIds.includes("focus-volunteer")), "focus-ga.org refuses automated requests");
    for (const m of MANUAL_DETAILS) {
      listing(m.listingId);
      assert.ok(!PHRASE_CHECKS.some((c) => c.listingIds.includes(m.listingId)), `${m.listingId} has a phrase check too`);
    }
    const report = buildReport(CATALOG, EMPTY, EMPTY, [], NOV_8, withSourceStatus);
    const line = report.manualOnly.find((m) => m.includes("`focus-volunteer`") && m.includes("details"));
    assert.match(line ?? "", /checked by hand; focus-ga\.org refuses the checker's requests \(HTTP 403/);
    assert.ok(report.manualOnly.some((m) => m.includes("`meals-by-grace-pantry`") && m.includes("isn't checked automatically")), "others keep the general wording");
  });

  test("a listing whose availability this run flagged for review isn't listed again as stale", () => {
    // Sunday delivery: "open" hand-checked Oct 19, stale by Nov 8; the calendar check was inconclusive.
    const inconclusive: ListingCheck = {
      listingId: "meals-by-grace-sunday-delivery",
      source: "Meals by Grace calendar",
      url: MEALS_BY_GRACE_CALENDAR.url,
      outcome: "checked",
      detailsConfirmed: false,
      availabilityConfirmed: null,
      availabilityObserved: null,
      reviewReason: 'no upcoming Sunday Service shifts on the calendar. The last reliable status is kept as history and shown as "Openings not confirmed".',
      availabilityUnsupported: "the calendar showed no upcoming shifts for this role.",
      missing: [],
      redirectedTo: null,
    };
    const report = buildReport(OCTOBER_CATALOG, EMPTY, EMPTY, [inconclusive], NOV_8, withSourceStatus);
    const sunday = report.actions.filter((a) => a.includes("`meals-by-grace-sunday-delivery`"));
    assert.equal(sunday.length, 1);
    assert.match(sunday[0], /Review by hand/);
    // Without that review item, the stale status is still reported.
    const alone = buildReport(OCTOBER_CATALOG, EMPTY, EMPTY, [], NOV_8, withSourceStatus);
    assert.ok(alone.actions.some((a) => a.includes("`meals-by-grace-sunday-delivery`") && a.includes('now shown as "Openings not confirmed"')));
    // Other stale listings are unaffected.
    assert.ok(report.actions.some((a) => a.includes("`nfcc-student-pantry-thrift`") && a.includes("Re-check the sign-up page")));
  });

  test("the Furkids page is linked at its final address (no redirect)", () => {
    const furkids = listing("furkids-cat-shelter-caretaker");
    assert.equal(furkids.sourceUrl, "https://furkids.org/volunteer/youth-opportunities/");
    const check = PHRASE_CHECKS.find((c) => c.listingIds.includes(furkids.id))!;
    assert.equal(check.url, furkids.sourceUrl);
  });
});

describe("catalog check commit messages", () => {
  test("each change to source-status.json gets its own line, and the run is linked", () => {
    const message = catalogCommitMessage(
      ["Tree Planting (Trees Atlanta, `tree-planting`): details re-verified 2026-11-25", "Meals (Meals by Grace, `meals`): availability changed from \"open\" to \"full\" (2026-11-25)"],
      "https://github.com/example/repo/actions/runs/2",
    );
    assert.equal(
      message,
      [
        "Catalog check: 2 updates to listing status",
        "",
        "Changes:",
        "- Tree Planting (Trees Atlanta, tree-planting): details re-verified 2026-11-25",
        '- Meals (Meals by Grace, meals): availability changed from "open" to "full" (2026-11-25)',
        "",
        "Automatic catalog check: https://github.com/example/repo/actions/runs/2",
        "",
      ].join("\n"),
    );
    assert.equal(catalogCommitMessage([]), "Catalog check: update listing status\n");
  });
});
