import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MEALS_BY_GRACE_CALENDAR, ROBOTS_EXCEPTIONS } from "@/data/source-checks";
import { availabilityView, signupAction } from "@/lib/availability";
import { availabilityProblems } from "@/lib/catalog-rules";
import { applyChecks, buildReport, runChecks, serializeStatus } from "@/lib/source-check/checks";
import { type FetchLike, type FetchOutcome, PoliteFetcher } from "@/lib/source-check/fetcher";
import { MAX_UNREADABLE_SHARE, parseCalendar, verdictFor } from "@/lib/source-check/meals-by-grace";
import { type SourceStatusFile, withSourceStatus } from "@/lib/source-status";
import { calendarPage, entry, NOVEMBER_2026, OCTOBER_2026 } from "./fixtures/meals-by-grace-calendars";
import { OCTOBER_CATALOG as CATALOG } from "./fixtures/october-catalog";

// Calendar pages here are synthetic: they reproduce the structure of the public
// Meals by Grace calendar (table.calendar > td > div.divent) with made-up shifts,
// so no content is copied and no test touches the live site. The exception is
// tests/fixtures/meals-by-grace-calendars.ts, which transcribes the titles and
// statuses of two real calendars (and nothing else) for regression tests.

const NOW = new Date("2026-10-21T14:00:00Z"); // Wed Oct 21, 10 AM Eastern
const EMPTY: SourceStatusFile = { listings: {} };
const SUNDAY = MEALS_BY_GRACE_CALENDAR.listings[0];
const PANTRY = MEALS_BY_GRACE_CALENDAR.listings[1];
const SUNDAY_ID = "meals-by-grace-sunday-delivery";
const PANTRY_ID = "meals-by-grace-pantry";

type State = "register" | "full" | "past" | "odd" | "both";

function shift(name: string, date: string, state: State): string {
  const status =
    state === "register"
      ? '<div style="color:DarkGreen;font-weight:bold;"><a style="color:#0070c0" class="ae1" href="NewRegister.aspx?evtkey=1"><div style="border:2px solid">Register to Serve</div></a>'
      : state === "full"
        ? '<div style="color:DarkGreen;font-weight:bold;"><ul class="ulcal"><li><b>FULL</b></li></ul>'
        : state === "odd"
          ? '<div style="color:DarkGreen;"><ul class="ulcal"><li><b>CANCELLED</b></li></ul>'
          : state === "both"
            ? '<a href="NewRegister.aspx?evtkey=2">Register to Serve</a><b>FULL</b>'
            : "";
  return `<div class="divent"><div style="color:DarkGreen;font-weight:bold;">${name} ${date}<div style="margin-left:10px;"><small>1:00 pm - 2:30 pm</small></div></div><div style="margin-left:10px"><small>${status}</small></div></div></div>`;
}

function calendar(...cells: string[][]): string {
  const tds = cells
    .map((entries, i) => `<td style="vertical-align:top"><div>${i + 1}</div>${entries.join("")}</td>`)
    .join("");
  return `<html><body><h2>October 2026 Service Days</h2><table class="calendar" border="1"><tr><td><b>Sunday</b></td></tr><tr>${tds}</tr></table></body></html>`;
}

const page = (html: string): Extract<FetchOutcome, { ok: true }> => ({
  ok: true,
  url: MEALS_BY_GRACE_CALENDAR.url,
  finalUrl: MEALS_BY_GRACE_CALENDAR.url,
  status: 200,
  redirects: [],
  text: html,
});

async function check(html: string | FetchOutcome) {
  const outcome = typeof html === "string" ? page(html) : html;
  const getter = {
    async get(url: string): Promise<FetchOutcome> {
      if (url === MEALS_BY_GRACE_CALENDAR.url) return outcome;
      return { ok: false, url, kind: "network", status: null, message: "not mocked", redirects: [] };
    },
  };
  const checks = (await runChecks(CATALOG, getter, NOW)).filter((c) => c.listingId.startsWith("meals-by-grace"));
  return { checks, by: (id: string) => checks.find((c) => c.listingId === id)! };
}

describe("Meals by Grace calendar parsing", () => {
  test("reads shift names, both date formats and states, ignoring the deadline list", () => {
    const html = calendar(
      [shift("Sunday Service -", "10/25/2026", "register")],
      [
        shift("Volunteer @ Grace Restored Thrift Store", "10/24/26", "full"),
        '<div style="margin-left:5px"><small><u>Registration Deadline</u></small><ul class="ulcal"><li>6:00 pm for 10/25 Sunday Service - 10/25/2026</li></ul></div>',
      ],
      [shift("Stock Pantry", "10/06/2026", "past")],
    );
    const parsed = parseCalendar(html);
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.shifts, [
      { name: "sunday service", date: "2026-10-25", state: "register" },
      { name: "volunteer @ grace restored thrift store", date: "2026-10-24", state: "full" },
      { name: "stock pantry", date: "2026-10-06", state: "none" },
    ]);
  });

  test("malformed markup or a changed layout is reported, not guessed", () => {
    assert.deepEqual(parseCalendar("<html><p>We moved our calendar!</p></html>").ok, false);
    assert.equal(parseCalendar('<table class="calendar"><tr><td>1</td></tr>').ok, false, "unclosed table");
    assert.equal(parseCalendar('<table class="calendar"><tr><td>nothing</td></tr></table>').ok, false, "no shifts");
    const noDate = parseCalendar('<table class="calendar"><tr><td><div class="divent">Sunday Service</div></td></tr></table>');
    assert.equal(noDate.ok, false);
    const badDate = parseCalendar(calendar([shift("Stock Pantry", "13/45/2026", "full")]));
    assert.equal(badDate.ok, false);
  });

  test("a shift showing both statuses, or unknown wording, is ambiguous", () => {
    const parsed = parseCalendar(calendar([shift("Pantry Prep", "10/29/2026", "both")], [shift("Pantry Prep", "10/30/2026", "odd")]));
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.shifts.map((s) => s.state), ["ambiguous", "ambiguous"]);
  });
});

describe("Meals by Grace availability verdicts", () => {
  const verdict = (listing: typeof SUNDAY, html: string) => {
    const parsed = parseCalendar(html);
    assert.ok(parsed.ok);
    return verdictFor(listing, parsed.shifts, NOW, "America/New_York");
  };

  test("open: an upcoming matching shift clearly shows Register to Serve", () => {
    const v = verdict(SUNDAY, calendar([shift("Sunday Service -", "10/25/2026", "register")]));
    assert.equal(v.kind, "observed");
    assert.ok(v.kind === "observed" && v.status === "open");
  });

  test("full: every upcoming matching shift clearly shows FULL", () => {
    const v = verdict(
      SUNDAY,
      calendar(
        [shift("Sunday Service -", "10/25/2026", "full")],
        [shift("Sunday Service - Kids in the Kitchen -", "11/01/2026", "full")],
        [shift("Sunday Service -", "11/08/2026", "full")],
      ),
    );
    assert.ok(v.kind === "observed" && v.status === "full" && v.full === 3);
    assert.equal(
      v.detail,
      "All upcoming Sunday Service shifts on the Meals by Grace calendar were marked FULL. Check the calendar in case a spot opens up.",
    );
  });

  test("mixed: some full, one open, is open", () => {
    const v = verdict(
      PANTRY,
      calendar(
        [shift("Stock Pantry", "10/27/2026", "full")],
        [shift("Pantry Service AM", "10/28/2026", "full"), shift("Pantry Service PM", "10/28/2026", "full")],
        [shift("Pantry Prep", "10/29/2026", "register")],
      ),
    );
    assert.ok(v.kind === "observed" && v.status === "open" && v.open === 1 && v.full === 3);
  });

  test("today's and past shifts don't count; other programs are ignored", () => {
    const html = calendar(
      [shift("Pantry Service AM", "10/21/2026", "register")], // today: the deadline may have passed
      [shift("Pantry Service AM", "10/14/2026", "past")],
      [shift("Amazon Sort Day PM", "10/23/2026", "register")], // not a pantry listing shift
    );
    const v = verdict(PANTRY, html);
    assert.equal(v.kind, "inconclusive");
    assert.match(v.kind === "inconclusive" ? v.reason : "", /no upcoming pantry shifts/);
  });

  test("an upcoming matching shift with unexpected wording makes the result inconclusive", () => {
    const v = verdict(
      SUNDAY,
      calendar([shift("Sunday Service -", "10/25/2026", "register")], [shift("Sunday Service -", "11/01/2026", "odd")]),
    );
    assert.equal(v.kind, "inconclusive", "never 'open' while any matching shift is unclear");
    const blank = verdict(SUNDAY, calendar([shift("Sunday Service -", "10/25/2026", "past")]));
    assert.equal(blank.kind, "inconclusive", "an upcoming shift with no status at all is unclear too");
  });
});

describe("Meals by Grace in the full check", () => {
  const OPEN_PAGE = calendar(
    [shift("Sunday Service -", "10/25/2026", "register")],
    [shift("Pantry Prep", "10/29/2026", "register"), shift("Stock Pantry", "10/27/2026", "full")],
  );
  // Shows shifts through Nov 8, more than 14 days past "today" (Oct 21).
  const FULL_PAGE = calendar(
    [shift("Sunday Service -", "10/25/2026", "full")],
    [shift("Pantry Prep", "10/29/2026", "full"), shift("Stock Pantry", "10/27/2026", "full")],
    [shift("Sunday Service -", "11/08/2026", "full"), shift("Pantry Prep", "11/05/2026", "full")],
  );

  test("the calendar is fetched once for both listings", async () => {
    const requested: string[] = [];
    await runChecks(
      CATALOG,
      {
        async get(url) {
          requested.push(url);
          return page(OPEN_PAGE);
        },
      },
      NOW,
    );
    assert.equal(requested.filter((u) => u === MEALS_BY_GRACE_CALENDAR.url).length, 1);
  });

  test("open matching the hand check from 2 days ago writes nothing (no churn)", async () => {
    const { checks } = await check(OPEN_PAGE);
    assert.deepEqual(applyChecks(CATALOG, EMPTY, checks, NOW, withSourceStatus), EMPTY);
  });

  test("full replaces open at once, with our own wording, and passes catalog rules", async () => {
    const { checks } = await check(FULL_PAGE);
    const next = applyChecks(CATALOG, EMPTY, checks, NOW, withSourceStatus);
    const entry = next.listings[SUNDAY_ID];
    assert.equal(entry.availability?.status, "full");
    assert.equal(entry.availability?.confirmedAt, "2026-10-21T14:00:00Z");
    const shown = withSourceStatus(CATALOG.find((o) => o.id === SUNDAY_ID)!, entry);
    assert.equal(shown.availability.status, "full");
    assert.match(shown.availability.detail, /marked FULL/);
    assert.deepEqual(availabilityProblems(shown), []);
    const original = CATALOG.find((o) => o.id === SUNDAY_ID)!;
    assert.equal(shown.minAge, original.minAge, "no other facts change");
    assert.equal(shown.description, original.description);
    assert.equal(shown.signup, original.signup);
    const report = buildReport(CATALOG, EMPTY, next, checks, NOW, withSourceStatus);
    assert.ok(report.updates.some((u) => u.includes('changed from "open" to "full"')));
    // Running again with the same page changes nothing.
    const again = applyChecks(CATALOG, next, checks, new Date("2026-10-21T20:00:00Z"), withSourceStatus);
    assert.equal(serializeStatus(again), serializeStatus(next));
  });

  test("no matching shifts, a changed layout or unexpected wording keep the last status as history but stop confirming it", async () => {
    const previous: SourceStatusFile = {
      listings: {
        [SUNDAY_ID]: { availability: { status: "full", confirmedAt: "2026-10-20T10:00:00Z", detail: "Every upcoming Sunday Service shift on the Meals by Grace calendar was marked FULL." } },
      },
    };
    const pages = [
      calendar([shift("Stock Pantry", "10/27/2026", "full")]),
      "<html><p>Calendar coming soon</p></html>",
      calendar([shift("Sunday Service -", "10/25/2026", "odd")]),
    ];
    for (const html of pages) {
      const { checks, by } = await check(html);
      const sunday = by(SUNDAY_ID);
      assert.ok(sunday.outcome === "checked" && sunday.availabilityObserved === null && sunday.reviewReason);
      const next = applyChecks(CATALOG, previous, checks, NOW, withSourceStatus);
      // The last reliable observation is kept unchanged (no refreshed timestamp)...
      assert.deepEqual(next.listings[SUNDAY_ID].availability, previous.listings[SUNDAY_ID].availability);
      // ...and marked unconfirmed, so it isn't presented as current.
      assert.equal(next.listings[SUNDAY_ID].unconfirmed?.status, "full");
      assert.equal(next.listings[SUNDAY_ID].unconfirmed?.since, "2026-10-21T14:00:00Z");
      const report = buildReport(CATALOG, previous, next, checks, NOW, withSourceStatus);
      assert.ok(report.actions.some((a) => a.includes(SUNDAY_ID) && a.includes("last reliable status is kept")));
      assert.ok(report.updates.some((u) => u.includes(SUNDAY_ID) && u.includes("no longer confirmed")));
    }
  });

  test("request failures change nothing and are warnings", async () => {
    for (const kind of ["network", "timeout", "blocked", "robots-disallowed"] as const) {
      const { checks, by } = await check({ ok: false, url: MEALS_BY_GRACE_CALENDAR.url, kind, status: null, message: kind, redirects: [] });
      assert.equal(by(PANTRY_ID).outcome, "failed");
      assert.deepEqual(applyChecks(CATALOG, EMPTY, checks, NOW, withSourceStatus), EMPTY);
      const report = buildReport(CATALOG, EMPTY, EMPTY, checks, NOW, withSourceStatus);
      assert.ok(report.warnings.some((w) => w.includes(PANTRY_ID) && w.includes("Nothing was changed")));
    }
  });

  test("a newer hand check in the catalog wins over an older observation, which is then dropped", () => {
    const sunday = CATALOG.find((o) => o.id === SUNDAY_ID)!;
    const stale = { availability: { status: "full" as const, confirmedAt: "2026-10-01T10:00:00Z", detail: "x" } };
    assert.equal(withSourceStatus(sunday, stale), sunday);
    assert.deepEqual(applyChecks(CATALOG, { listings: { [SUNDAY_ID]: stale } }, [], NOW, withSourceStatus), EMPTY);
  });
});

describe("Meals by Grace robots.txt exception", () => {
  const exception = ROBOTS_EXCEPTIONS[0];

  function fetcherWith(robots: { status: number; body?: string; headers?: Record<string, string> }, exceptions = ROBOTS_EXCEPTIONS) {
    const calls: string[] = [];
    const impl: FetchLike = async (url) => {
      calls.push(url);
      if (url.endsWith("/robots.txt")) return new Response(robots.body ?? "", { status: robots.status, headers: robots.headers });
      return new Response("<p>calendar</p>", { status: 200, headers: { "content-type": "text/html" } });
    };
    return { f: new PoliteFetcher({ fetch: impl, userAgent: "VolunLocateBot/1.0", sleep: async () => {}, robotsExceptions: exceptions }), calls };
  }

  test("is documented with its evidence and check date", () => {
    assert.equal(exception.origin, "https://mealsbygrace.org");
    assert.deepEqual(exception.allowPaths, ["/Calendar.aspx"]);
    assert.match(exception.checkedOn, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(exception.evidence, /302/);
  });

  test("allows only the calendar, only while robots.txt redirects to an invalid URL", async () => {
    const { f } = fetcherWith({ status: 302, headers: { location: "http://" } });
    assert.equal((await f.get("https://mealsbygrace.org/Calendar.aspx")).ok, true);
    for (const path of ["/Volunteer.aspx", "/NewRegister.aspx?evtkey=1", "/Calendar.aspx?month=11"]) {
      const out = await f.get(`https://mealsbygrace.org${path}`);
      assert.equal(!out.ok && out.kind, "robots-disallowed", path);
    }
  });

  test("a readable robots.txt is obeyed instead of the exception", async () => {
    const { f } = fetcherWith({ status: 200, body: "User-agent: *\nDisallow: /\n", headers: { "content-type": "text/plain" } });
    const out = await f.get("https://mealsbygrace.org/Calendar.aspx");
    assert.equal(!out.ok && out.kind, "robots-disallowed");
  });

  test("a server error on robots.txt isn't covered by the exception", async () => {
    const { f } = fetcherWith({ status: 503 });
    const out = await f.get("https://mealsbygrace.org/Calendar.aspx");
    assert.equal(!out.ok && out.kind, "robots-disallowed");
  });

  test("the general policy is unchanged for every other site", async () => {
    const { f } = fetcherWith({ status: 302, headers: { location: "http://" } });
    const out = await f.get("https://other.example/Calendar.aspx");
    assert.equal(!out.ok && out.kind, "robots-disallowed");
    const without = fetcherWith({ status: 302, headers: { location: "http://" } }, []);
    const out2 = await without.f.get("https://mealsbygrace.org/Calendar.aspx");
    assert.equal(!out2.ok && out2.kind, "robots-disallowed");
  });
});

describe("regressions from the PR #5 review", () => {
  const pantryFullThrough = (lastDay: string) =>
    calendar([shift("Stock Pantry", "10/27/2026", "full")], [shift("Pantry Prep", lastDay, "full")]);

  test("full needs at least 14 days of the calendar visible beyond today", () => {
    const parse = (html: string) => {
      const p = parseCalendar(html);
      assert.ok(p.ok);
      return p.shifts;
    };
    // Oct 21 + 14 days = Nov 4.
    const short = verdictFor(PANTRY, parse(pantryFullThrough("11/03/2026")), NOW, "America/New_York");
    assert.equal(short.kind, "inconclusive");
    assert.match(short.kind === "inconclusive" ? short.reason : "", /less than 14 days ahead, so later shifts may be open/);
    const enough = verdictFor(PANTRY, parse(pantryFullThrough("11/04/2026")), NOW, "America/New_York");
    assert.ok(enough.kind === "observed" && enough.status === "full");
  });

  test("month-end: one visible full shift isn't called full, but one open shift is still open", () => {
    const oct28 = new Date("2026-10-28T14:00:00Z");
    const full = parseCalendar(calendar([shift("Pantry Prep", "10/29/2026", "full")]));
    assert.ok(full.ok);
    assert.equal(verdictFor(PANTRY, full.shifts, oct28, "America/New_York").kind, "inconclusive");
    const open = parseCalendar(calendar([shift("Pantry Prep", "10/29/2026", "register")]));
    assert.ok(open.ok);
    const v = verdictFor(PANTRY, open.shifts, oct28, "America/New_York");
    assert.ok(v.kind === "observed" && v.status === "open", "the open rule is unchanged");
  });

  test("impossible calendar dates are rejected", () => {
    for (const date of ["02/31/2026", "04/31/2026", "02/29/2026", "00/10/2026", "10/00/2026"]) {
      const p = parseCalendar(calendar([shift("Stock Pantry", date, "full")]));
      assert.equal(p.ok, false, date);
      assert.match(!p.ok ? p.reason : "", /impossible date/);
    }
    assert.equal(parseCalendar(calendar([shift("Stock Pantry", "02/29/2028", "full")])).ok, true, "leap day");
  });

  test("a bare-date manual check wins over automated evidence from the same Eastern day", () => {
    const sunday = CATALOG.find((o) => o.id === SUNDAY_ID)!;
    const manual = { ...sunday, availability: { status: "full" as const, checkedAt: "2026-10-21", detail: "Checked by hand." } };
    const observe = (confirmedAt: string) => withSourceStatus(manual, { availability: { status: "open", confirmedAt, detail: "obs" } });
    assert.equal(observe("2026-10-21T14:00:00Z").availability.status, "full", "10 AM Eastern, same day");
    assert.equal(observe("2026-10-22T03:59:59Z").availability.status, "full", "11:59 PM Eastern, same day");
    assert.equal(observe("2026-10-22T04:00:00Z").availability.status, "open", "midnight Eastern, next day");
    // applyChecks drops a same-day observation instead of keeping it around.
    const catalog = CATALOG.map((o) => (o.id === SUNDAY_ID ? manual : o));
    const stale = { listings: { [SUNDAY_ID]: { availability: { status: "open" as const, confirmedAt: "2026-10-21T14:00:00Z", detail: "obs" } } } };
    assert.deepEqual(applyChecks(catalog, stale, [], NOW, withSourceStatus), EMPTY);
  });

  test("full manual timestamps are compared exactly", () => {
    const sunday = CATALOG.find((o) => o.id === SUNDAY_ID)!;
    const manual = { ...sunday, availability: { status: "full" as const, checkedAt: "2026-10-21T15:00:00Z", detail: "Checked by hand." } };
    const observe = (confirmedAt: string) => withSourceStatus(manual, { availability: { status: "open", confirmedAt, detail: "obs" } });
    assert.equal(observe("2026-10-21T14:59:59Z").availability.status, "full");
    assert.equal(observe("2026-10-21T15:00:00Z").availability.status, "full", "a tie goes to the manual check");
    assert.equal(observe("2026-10-21T15:00:01Z").availability.status, "open");
  });

  test("invalid hand-edited observations are ignored and then dropped", () => {
    const sunday = CATALOG.find((o) => o.id === SUNDAY_ID)!;
    for (const status of ["none-listed", "unverified", "waitlist"] as const) {
      const entry = { availability: { status, confirmedAt: "2026-12-01T00:00:00Z", detail: "edited by hand" } };
      assert.equal(withSourceStatus(sunday, entry), sunday, status);
      assert.deepEqual(applyChecks(CATALOG, { listings: { [SUNDAY_ID]: entry } }, [], NOW, withSourceStatus), EMPTY, status);
    }
  });

  test("with the exception active, a calendar redirect to a login or other page is refused", async () => {
    const routes: Record<string, Response> = {};
    const calls: string[] = [];
    const impl: FetchLike = async (url) => {
      calls.push(url);
      if (url === "https://mealsbygrace.org/robots.txt") return new Response("", { status: 302, headers: { location: "http://" } });
      if (url === "https://other.example/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { status: 200 });
      return routes[url] ?? new Response("<p>x</p>", { status: 200, headers: { "content-type": "text/html" } });
    };
    const f = new PoliteFetcher({ fetch: impl, userAgent: "VolunLocateBot/1.0", sleep: async () => {}, robotsExceptions: ROBOTS_EXCEPTIONS });
    routes["https://mealsbygrace.org/Calendar.aspx"] = new Response("", { status: 302, headers: { location: "/Login.aspx?ReturnUrl=Calendar.aspx" } });
    const login = await f.get("https://mealsbygrace.org/Calendar.aspx");
    assert.equal(!login.ok && login.kind, "robots-disallowed");
    assert.ok(!calls.includes("https://mealsbygrace.org/Login.aspx?ReturnUrl=Calendar.aspx"), "the login page is never requested");

    routes["https://mealsbygrace.org/Calendar.aspx"] = new Response("", { status: 302, headers: { location: "https://other.example/Calendar.aspx" } });
    const elsewhere = await f.get("https://mealsbygrace.org/Calendar.aspx");
    assert.equal(!elsewhere.ok && elsewhere.kind, "robots-disallowed", "the other site's robots.txt applies, not the exception");
  });
});

describe("unconfirmed availability (limited calendar, ambiguous evidence)", () => {
  const OCT_23 = new Date("2026-10-23T14:00:00Z");
  const sunday = CATALOG.find((o) => o.id === SUNDAY_ID)!;
  const runAt = async (html: string | FetchOutcome, now: Date, previous: SourceStatusFile = EMPTY) => {
    const outcome = typeof html === "string" ? page(html) : html;
    const checks = (
      await runChecks(CATALOG, { get: async (url) => (url === MEALS_BY_GRACE_CALENDAR.url ? outcome : { ok: false, url, kind: "network", status: null, message: "not mocked", redirects: [] }) }, now)
    ).filter((c) => c.listingId.startsWith("meals-by-grace"));
    return { checks, next: applyChecks(CATALOG, previous, checks, now, withSourceStatus) };
  };
  // Oct 23: every remaining October Sunday shift is full; nothing later is posted yet.
  const LIMITED_FULL = calendar([shift("Sunday Service -", "10/25/2026", "full")], [shift("Stock Pantry", "10/27/2026", "full")]);

  test("Meals by Grace with a limited, all-full calendar: open becomes unconfirmed, never full", async () => {
    assert.equal(sunday.availability.status, "open");
    assert.equal(sunday.availability.checkedAt, "2026-10-19");
    const { next } = await runAt(LIMITED_FULL, OCT_23);
    const entry = next.listings[SUNDAY_ID];
    assert.equal(entry.availability, undefined, "no new observation: the calendar didn't prove full");
    assert.deepEqual(entry.unconfirmed, {
      status: "open",
      since: "2026-10-23T14:00:00Z",
      reason: "every shift on the calendar was full, and later dates weren't posted yet.",
    });
    const shown = withSourceStatus(sunday, entry);
    assert.equal(shown.availability.status, "open", "the last reliable status is kept as history");
    assert.equal(shown.availability.checkedAt, "2026-10-19", "and its date isn't refreshed");
    assert.deepEqual(availabilityProblems(shown), []);
    const view = availabilityView(shown, OCT_23);
    assert.equal(view.status, "unverified");
    assert.equal(view.label, "Openings not confirmed");
    assert.match(view.detail, /When last confirmed on Monday, October 19, 2026: sign-up open\. A check on Friday, October 23, 2026 couldn't confirm it: every shift on the calendar was full/);
    const action = signupAction(shown, OCT_23);
    assert.equal(action.primary, false);
    assert.equal(action.label, "See what's open on the Meals by Grace calendar");
  });

  test("repeated inconclusive runs keep the first unconfirmed time (no churn)", async () => {
    const first = await runAt(LIMITED_FULL, OCT_23);
    const second = await runAt(LIMITED_FULL, new Date("2026-10-24T14:00:00Z"), first.next);
    assert.equal(serializeStatus(second.next), serializeStatus(first.next));
  });

  test("ambiguous wording also stops confirming open, but isn't called full", async () => {
    const { next } = await runAt(calendar([shift("Sunday Service -", "10/25/2026", "odd")], [shift("Sunday Service -", "11/22/2026", "full")]), OCT_23);
    assert.equal(next.listings[SUNDAY_ID].availability, undefined);
    assert.equal(next.listings[SUNDAY_ID].unconfirmed?.status, "open");
  });

  test("source failures never mark anything unconfirmed", async () => {
    for (const kind of ["network", "timeout", "blocked", "robots-disallowed", "http-error"] as const) {
      const { next } = await runAt({ ok: false, url: MEALS_BY_GRACE_CALENDAR.url, kind, status: null, message: kind, redirects: [] }, OCT_23);
      assert.deepEqual(next, EMPTY, kind);
    }
  });

  test("a genuinely full calendar (14+ days visible) is recorded as full and clears unconfirmed", async () => {
    const before = (await runAt(LIMITED_FULL, OCT_23)).next;
    const fullPage = calendar(
      [shift("Sunday Service -", "10/25/2026", "full")],
      [shift("Sunday Service -", "11/01/2026", "full"), shift("Sunday Service -", "11/08/2026", "full")],
    );
    const { next } = await runAt(fullPage, new Date("2026-10-24T14:00:00Z"), before);
    const entry = next.listings[SUNDAY_ID];
    assert.equal(entry.availability?.status, "full");
    assert.equal(entry.unconfirmed, undefined);
    assert.equal(availabilityView(withSourceStatus(sunday, entry), new Date("2026-10-24T15:00:00Z")).status, "full");
  });

  test("a confirmed open shift re-confirms open at once and clears unconfirmed", async () => {
    const before = (await runAt(LIMITED_FULL, OCT_23)).next;
    const { next } = await runAt(calendar([shift("Sunday Service -", "11/01/2026", "register")]), new Date("2026-10-24T14:00:00Z"), before);
    const entry = next.listings[SUNDAY_ID];
    assert.deepEqual(entry.availability, {
      status: "open",
      confirmedAt: "2026-10-24T14:00:00Z",
      detail: "The Meals by Grace calendar showed at least one upcoming Sunday Service shift open for registration.",
    });
    assert.equal(entry.unconfirmed, undefined);
    assert.equal(availabilityView(withSourceStatus(sunday, entry), new Date("2026-10-24T15:00:00Z")).status, "open");
  });

  test("the student-facing wording claims only what was seen: at least one open shift", () => {
    // One open shift among full ones, as on the real calendar on 2026-11-13.
    const parsed = parseCalendar(
      calendar(
        [shift("Stock Pantry", "10/27/2026", "full"), shift("Pantry Service AM", "10/28/2026", "register")],
        [shift("Pantry Service PM", "10/28/2026", "full"), shift("Pantry Prep", "10/29/2026", "full")],
      ),
    );
    assert.ok(parsed.ok);
    const v = verdictFor(PANTRY, parsed.shifts, NOW, "America/New_York");
    assert.ok(v.kind === "observed" && v.status === "open" && v.open === 1 && v.full === 3);
    assert.equal(v.detail, "The Meals by Grace calendar showed at least one upcoming pantry shift open for registration.");
    // It mustn't suggest every kind of pantry shift was open.
    assert.doesNotMatch(v.detail, /Stock Pantry|Pantry Prep|Pantry Service|shifts/);
  });

  test("a stored observation with outdated wording is rewritten once, then left alone", async () => {
    const open = calendar([shift("Pantry Service AM", "10/28/2026", "register")], [shift("Sunday Service -", "10/25/2026", "register")]);
    // Confirmed yesterday, so the refresh rule alone wouldn't rewrite it.
    const previous: SourceStatusFile = {
      listings: {
        [PANTRY_ID]: {
          availability: {
            status: "open",
            confirmedAt: "2026-10-20T14:00:00Z",
            detail: "The Meals by Grace calendar showed upcoming pantry shifts (Pantry Service, Stock Pantry, Pantry Prep) open for registration.",
          },
        },
      },
    };
    const first = (await runAt(open, NOW, previous)).next;
    assert.deepEqual(first.listings[PANTRY_ID].availability, {
      status: "open",
      confirmedAt: "2026-10-21T14:00:00Z",
      detail: "The Meals by Grace calendar showed at least one upcoming pantry shift open for registration.",
    });
    // The next day's run sees the same status and wording: nothing to write, so no new pull request.
    const second = (await runAt(open, new Date("2026-10-22T14:00:00Z"), first)).next;
    assert.deepEqual(second, first);
  });

  test("a newer hand check in the catalog supersedes the unconfirmed marker", async () => {
    const before = (await runAt(LIMITED_FULL, OCT_23)).next;
    const rechecked = { ...sunday, availability: { ...sunday.availability, checkedAt: "2026-10-23" } };
    assert.equal(withSourceStatus(rechecked, before.listings[SUNDAY_ID]).availability.unconfirmedAt, undefined, "same-day hand check wins");
    const catalog = CATALOG.map((o) => (o.id === SUNDAY_ID ? rechecked : o));
    assert.equal(applyChecks(catalog, before, [], OCT_23, withSourceStatus).listings[SUNDAY_ID], undefined);
  });

  test("an unconfirmed marker for a different status, or a malformed one, is ignored and dropped", () => {
    for (const unconfirmed of [
      { status: "full" as const, since: "2026-10-23T14:00:00Z", reason: "x" },
      { status: "open" as const, since: "2026-10-23T14:00:00Z", reason: " " },
    ]) {
      assert.equal(withSourceStatus(sunday, { unconfirmed }), sunday);
      assert.deepEqual(applyChecks(CATALOG, { listings: { [SUNDAY_ID]: { unconfirmed } } }, [], OCT_23, withSourceStatus), EMPTY);
    }
  });
});

test("a hand-edited unconfirmed marker without a reason doesn't crash and is ignored", () => {
  const sunday = CATALOG.find((o) => o.id === SUNDAY_ID)!;
  const broken = { unconfirmed: { status: "open", since: "2026-10-23T14:00:00Z" } } as unknown as Parameters<typeof withSourceStatus>[1];
  assert.equal(withSourceStatus(sunday, broken), sunday);
});

describe("real calendars: irregular one-off entries and the sponsor link (Nov 2026)", () => {
  const NOV_8 = new Date("2026-11-08T22:05:24Z"); // when the November page was fetched
  const OCT_20 = new Date("2026-10-21T00:27:00Z"); // Oct 20, 8:27 PM Eastern
  const verdicts = (html: string, now: Date) => {
    const parsed = parseCalendar(html);
    assert.ok(parsed.ok, !parsed.ok ? parsed.reason : "");
    return {
      parsed,
      sunday: verdictFor(SUNDAY, parsed.shifts, now, "America/New_York", parsed.unreadable),
      pantry: verdictFor(PANTRY, parsed.shifts, now, "America/New_York", parsed.unreadable),
    };
  };

  test("November 8: two irregular 5K titles are skipped, and both listings get a verdict", () => {
    const { parsed, sunday, pantry } = verdicts(calendarPage(NOVEMBER_2026), NOV_8);
    assert.equal(parsed.shifts.length, 43);
    assert.deepEqual(
      parsed.unreadable.map((u) => u.text.slice(0, 48)),
      ["gw 5k packet handout @ big peach dawson11/21/26 ", "gobble wobble 5k volunteer @ halycyon 2026/11/26"],
    );
    // Nov 15 shows Register to Serve; Nov 22 and 29 also show "Signup to Sponsor".
    assert.ok(sunday.kind === "observed" && sunday.status === "open" && sunday.open === 3 && sunday.full === 0);
    // Every pantry shift from Nov 10 to Nov 25 is FULL, and the page runs to Nov 30 (22 days ahead).
    assert.ok(pantry.kind === "observed" && pantry.status === "full" && pantry.full === 9);
  });

  test("October 21: the earlier calendar reads exactly as before", () => {
    const { parsed, sunday, pantry } = verdicts(calendarPage(OCTOBER_2026), OCT_20);
    assert.equal(parsed.shifts.length, 40);
    assert.deepEqual(parsed.unreadable, []);
    assert.ok(sunday.kind === "observed" && sunday.status === "open" && sunday.open === 1);
    assert.ok(pantry.kind === "observed" && pantry.status === "open" && pantry.open === 3 && pantry.full === 3);
  });

  test("the full check records the November results and clears the unconfirmed markers", async () => {
    // source-status.json as merged on Nov 8 (PR #15): both listings unconfirmed.
    const previous: SourceStatusFile = {
      listings: {
        [PANTRY_ID]: {
          availability: { status: "open", confirmedAt: "2026-10-26T16:49:18Z", detail: "The Meals by Grace calendar showed upcoming pantry shifts open for registration." },
          unconfirmed: { status: "open", since: "2026-11-08T16:42:44Z", reason: "the calendar page didn't show shifts in the expected format." },
        },
        [SUNDAY_ID]: { unconfirmed: { status: "open", since: "2026-10-23T18:01:31Z", reason: "every shift on the calendar was full, and later dates weren't posted yet." } },
      },
    };
    const getter = { get: async (url: string): Promise<FetchOutcome> => (url === MEALS_BY_GRACE_CALENDAR.url ? page(calendarPage(NOVEMBER_2026)) : { ok: false, url, kind: "network", status: null, message: "not mocked", redirects: [] }) };
    const checks = (await runChecks(CATALOG, getter, NOV_8)).filter((c) => c.listingId.startsWith("meals-by-grace"));
    assert.ok(checks.every((c) => c.outcome === "checked" && !c.reviewReason));
    const next = applyChecks(CATALOG, previous, checks, NOV_8, withSourceStatus);
    assert.equal(next.listings[SUNDAY_ID].availability?.status, "open");
    assert.equal(next.listings[SUNDAY_ID].unconfirmed, undefined);
    assert.equal(next.listings[PANTRY_ID].availability?.status, "full");
    assert.equal(next.listings[PANTRY_ID].availability?.confirmedAt, "2026-11-08T22:05:24Z");
    assert.equal(next.listings[PANTRY_ID].unconfirmed, undefined);
    const report = buildReport(CATALOG, previous, next, checks, NOV_8, withSourceStatus);
    assert.ok(!report.actions.some((a) => a.includes("meals-by-grace") && a.includes("Review by hand")));
    assert.ok(report.updates.some((u) => u.includes(PANTRY_ID) && u.includes('to "full"')));
  });

  test("Thursday delivery is read from its own shifts, and never counted as a pantry shift", () => {
    const parsed = parseCalendar(calendarPage(NOVEMBER_2026));
    assert.ok(parsed.ok);
    const { shifts } = parsed;
    const rule = (id: string) => MEALS_BY_GRACE_CALENDAR.listings.find((l) => l.listingId === id)!;
    const thursday = verdictFor(rule("meals-by-grace-thursday-delivery"), shifts, NOV_8, "America/New_York");
    assert.ok(thursday.kind === "observed" && thursday.status === "open" && thursday.open >= 2);
    assert.match(thursday.detail, /at least one upcoming Thursday Meal Delivery shift open/);
    const only = shifts.filter((x) => /thursday/i.test(x.name));
    assert.equal(verdictFor(rule(PANTRY_ID), only, NOV_8, "America/New_York").kind, "inconclusive");
  });

  test("the Signup to Sponsor link isn't a shift status; any other extra link still is", () => {
    const register = '<a href="NewRegister.aspx?evtkey=7"><div>Register to Serve</div></a>';
    const sponsor = '<br /><a style="color:#0070c0;" href="Calendar.aspx?evtkey=7"><div style="padding:5px;">Signup to Sponsor</div></a>';
    const states = (status: string) => {
      const p = parseCalendar(calendarPage([]).replace("<tr></tr>", `<tr><td>${entry("Sunday Service - 11/22/2026", "register", status)}</td></tr>`));
      assert.ok(p.ok);
      return p.shifts[0].state;
    };
    assert.equal(states(register + sponsor), "register");
    assert.equal(states(`<ul class="ulcal"><li><b>FULL</b></li></ul>${sponsor}`), "full");
    assert.equal(states(register + '<br /><a href="Waitlist.aspx?evtkey=7"><div>Join the waitlist</div></a>'), "ambiguous");
    assert.equal(states(register + '<br /><a href="Sponsor.aspx?evtkey=7"><div>Signup to Sponsor</div></a>'), "ambiguous", "only the calendar's own sponsor link");
  });

  test("an unreadable entry that may be a listing's shift makes only that listing inconclusive", () => {
    const html = calendarPage([
      ["Sunday Service -11/22/2026", "register"], // no space before the date
      ["Sunday Service - 11/29/2026", "register"],
      ["Stock Pantry 11/24/2026", "register"],
      ["Amazon Sort Day PM 11/23/2026", "full"],
      ["Amazon Sort Day PM 11/27/2026", "full"],
    ]);
    const { sunday, pantry } = verdicts(html, NOV_8);
    assert.equal(sunday.kind, "inconclusive", "never 'open' while one of its shifts couldn't be read");
    assert.match(sunday.kind === "inconclusive" ? sunday.reason : "", /1 calendar entry that may be Sunday Service shifts couldn't be read/);
    assert.ok(pantry.kind === "observed" && pantry.status === "open", "the pantry listing is unaffected");
  });

  test("an impossible date in an unrelated entry is skipped; in a listing's entry it blocks that listing", () => {
    const base: [string, "register" | "full"][] = [
      ["Sunday Service - 11/22/2026", "register"],
      ["Stock Pantry 11/24/2026", "register"],
      ["Amazon Sort Day PM 11/23/2026", "full"],
      ["Amazon Sort Day PM 11/27/2026", "full"],
    ];
    const unrelated = verdicts(calendarPage([...base, ["Amazon Sort Day PM 11/31/2026", "full"]]), NOV_8);
    assert.match(unrelated.parsed.unreadable[0].problem, /impossible date \(11\/31\/2026\)/);
    assert.ok(unrelated.sunday.kind === "observed" && unrelated.pantry.kind === "observed");
    const ours = verdicts(calendarPage([...base, ["Pantry Service AM 11/31/2026", "full"]]), NOV_8);
    assert.equal(ours.pantry.kind, "inconclusive");
    assert.equal(ours.sunday.kind, "observed");
  });

  test(`more than ${MAX_UNREADABLE_SHARE * 100}% unreadable entries means the layout changed`, () => {
    const readable: [string, "full"][] = [
      ["Stock Pantry 11/24/2026", "full"],
      ["Amazon Sort Day PM 11/23/2026", "full"],
      ["Amazon Sort Day PM 11/27/2026", "full"],
    ];
    assert.equal(parseCalendar(calendarPage([...readable, ["Fun Run 2026/11/26", "full"]])).ok, true, "1 of 4 is fine");
    const failed = parseCalendar(calendarPage([...readable, ["Fun Run 2026/11/26", "full"], ["Bake Sale Nov 28", "full"]]));
    assert.equal(failed.ok, false, "2 of 5 isn't");
    assert.match(!failed.ok ? failed.reason : "", /^2 of 5 calendar entries couldn't be read, e\.g\. a shift without a recognizable name and date \(layout changed\?\)$/);
  });
});
