import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { IMAGE_SOURCES } from "@/config/image-sources";
import { contentSecurityPolicy, securityHeaders } from "@/config/security-headers";
import { absoluteUrl, googleSiteVerification, PRODUCTION_ORIGIN, siteUrl } from "@/config/site-url";
import { CATALOG } from "@/data/catalog";
import { pageMetadata } from "@/lib/metadata";
import { isPartner, PARTNERS } from "@/data/partners";
import { EVENT_MARKUP_EXCLUSIONS, ORGANIZER_WEBSITES } from "@/data/structured-data";
import { LISTINGS } from "@/data/listings";
import { isCurrent } from "@/lib/opportunities";
import { buildTime, canonicalListing, directoryGroups, eventJsonLd, eventMarkupExclusion, isIndexable, listingDescription, listingTitle, serializeJsonLd, sitemapEntries, websiteJsonLd } from "@/lib/seo";
import { makeEvent, makeOngoing } from "./fixtures/opportunities";

// Security headers, the configured site URL, and what the sitemap lists.

describe("security headers", () => {
  const prod = securityHeaders({ dev: false });
  const get = (headers: typeof prod, key: string) => headers.find((h) => h.key === key)?.value;
  const directive = (csp: string, name: string) =>
    csp
      .split("; ")
      .find((d) => d.startsWith(`${name} `))
      ?.slice(name.length + 1)
      .split(" ");

  test("every page gets the baseline protections", () => {
    assert.equal(get(prod, "X-Content-Type-Options"), "nosniff");
    assert.equal(get(prod, "X-Frame-Options"), "DENY");
    assert.equal(get(prod, "Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.match(get(prod, "Permissions-Policy") ?? "", /geolocation=\(\)/);
    assert.match(get(prod, "Permissions-Policy") ?? "", /camera=\(\).*microphone=\(\)/);
    assert.equal(get(prod, "Cross-Origin-Opener-Policy"), "same-origin");
  });

  test("the content policy allows only the site's own resources and forbids framing", () => {
    const csp = contentSecurityPolicy({ dev: false });
    assert.deepEqual(directive(csp, "default-src"), ["'self'"]);
    assert.deepEqual(directive(csp, "frame-ancestors"), ["'none'"]);
    assert.deepEqual(directive(csp, "object-src"), ["'none'"]);
    assert.deepEqual(directive(csp, "base-uri"), ["'self'"]);
    assert.deepEqual(directive(csp, "form-action"), ["'self'"]);
    assert.deepEqual(directive(csp, "connect-src"), ["'self'"]);
    // No third-party hosts anywhere: no CDNs, no remote images, and page-view analytics
    // (Vercel Web Analytics) are served from the site's own domain.
    assert.doesNotMatch(csp, /https?:|\*/);
    // Listing photos go through /_next/image, so the photo hosts aren't (and needn't be) listed.
    for (const source of IMAGE_SOURCES) assert.ok(!csp.includes(source.hostname), source.hostname);
  });

  test("eval and websockets are allowed in development only", () => {
    assert.ok(!contentSecurityPolicy({ dev: false }).includes("unsafe-eval"));
    assert.ok(!contentSecurityPolicy({ dev: false }).includes("ws:"));
    assert.ok(directive(contentSecurityPolicy({ dev: true }), "script-src")?.includes("'unsafe-eval'"));
  });

  test("HSTS is sent in production only, without committing subdomains or preload", () => {
    assert.equal(get(prod, "Strict-Transport-Security"), "max-age=63072000");
    assert.equal(get(securityHeaders({ dev: true }), "Strict-Transport-Security"), undefined);
  });

  test("header names are unique and values are single-line", () => {
    assert.equal(new Set(prod.map((h) => h.key)).size, prod.length);
    for (const h of prod) assert.doesNotMatch(h.value, /[\r\n]/, h.key);
  });
});

describe("site URL", () => {
  test("without configuration, it's the production site", () => {
    assert.equal(PRODUCTION_ORIGIN, "https://volunlocate.vercel.app");
    assert.equal(siteUrl({}), PRODUCTION_ORIGIN);
    assert.equal(siteUrl({ SITE_URL: "  " }), PRODUCTION_ORIGIN);
    assert.equal(absoluteUrl("/events/x", {}), "https://volunlocate.vercel.app/events/x");
  });

  test("SITE_URL is used as an origin, without a trailing slash", () => {
    assert.equal(siteUrl({ SITE_URL: "https://volunlocate.example/" }), "https://volunlocate.example");
    assert.equal(absoluteUrl("/events/x", { SITE_URL: "https://volunlocate.example" }), "https://volunlocate.example/events/x");
    assert.equal(absoluteUrl("hours", { SITE_URL: "https://volunlocate.example" }), "https://volunlocate.example/hours");
  });

  test("anything that isn't a plain https origin is ignored", () => {
    for (const bad of ["http://volunlocate.example", "volunlocate.example", "https://volunlocate.example/app", "https://user:pw@volunlocate.example", "javascript:alert(1)", "https://volunlocate.example/?x=1"]) {
      assert.equal(siteUrl({ SITE_URL: bad }), PRODUCTION_ORIGIN, bad);
    }
  });

  test("Vercel's production domain is the fallback; SITE_URL wins", () => {
    assert.equal(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "volunlocate.vercel.app" }), "https://volunlocate.vercel.app");
    assert.equal(siteUrl({ SITE_URL: "https://volunlocate.example", VERCEL_PROJECT_PRODUCTION_URL: "volunlocate.vercel.app" }), "https://volunlocate.example");
    // A broken SITE_URL falls through rather than disabling the fallback.
    assert.equal(siteUrl({ SITE_URL: "nope", VERCEL_PROJECT_PRODUCTION_URL: "volunlocate.vercel.app" }), "https://volunlocate.vercel.app");
  });
});

describe("sitemap", () => {
  const AT = new Date("2026-10-20T12:00:00Z");
  const ORIGIN = "https://volunlocate.example";
  const catalog = [
    makeEvent({ id: "soon", lastVerifiedAt: "2026-10-19" }),
    makeEvent({ id: "ended", startsAt: "2026-10-10T13:00:00.000Z", endsAt: "2026-10-10T15:00:00.000Z" }),
    makeOngoing({ id: "role" }),
    makeOngoing({ id: "stale", lastVerifiedAt: "2026-06-01" }),
  ];

  test("empty until the site URL is configured", () => {
    assert.deepEqual(sitemapEntries(catalog, null, AT), []);
  });

  test("lists the home page and listings that are still shown, events and ongoing roles alike", () => {
    const urls = sitemapEntries(catalog, ORIGIN, AT).map((e) => e.url);
    assert.deepEqual(urls, [`${ORIGIN}/`, `${ORIGIN}/about`, `${ORIGIN}/opportunities`, `${ORIGIN}/privacy`, `${ORIGIN}/terms`, `${ORIGIN}/events/soon`, `${ORIGIN}/events/role`]);
  });

  test("ended events, stale roles, and the Saved and hours pages are never listed", () => {
    const urls = sitemapEntries(catalog, ORIGIN, AT).map((e) => e.url);
    for (const absent of ["ended", "stale", "saved", "hours"]) assert.ok(!urls.some((u) => u.includes(absent)), absent);
  });

  test("later dates of the same event point to the next one, which moves on once it's over", () => {
    const on = (id: string, day: string, extra = {}) =>
      makeEvent({ id, startsAt: `${day}T13:00:00.000Z`, endsAt: `${day}T15:00:00.000Z`, ...extra });
    const series = [on("dec", "2026-12-20"), on("nov", "2026-11-20"), on("elsewhere", "2026-11-01", { city: "Atlanta" }), on("cancelled", "2026-10-25", { isCancelled: true })];
    const canonical = (id: string, at: Date) => canonicalListing(series.find((o) => o.id === id)!, series, at).id;
    assert.deepEqual(["dec", "nov", "elsewhere"].map((id) => canonical(id, AT)), ["nov", "nov", "elsewhere"]);
    assert.equal(canonical("dec", new Date("2026-11-21T12:00:00Z")), "dec");
    const urls = sitemapEntries(series, ORIGIN, AT).map((e) => e.url);
    assert.ok(urls.includes(`${ORIGIN}/events/nov`) && !urls.includes(`${ORIGIN}/events/dec`));
    const role = makeOngoing();
    assert.equal(canonicalListing(role, [role, makeOngoing({ id: "o2" })], AT).id, role.id, "ongoing roles are always their own page");
  });

  test("a listing that somehow appears twice is listed once", () => {
    const entries = sitemapEntries([...catalog, makeEvent({ id: "soon", lastVerifiedAt: "2026-10-19" })], ORIGIN, AT);
    assert.equal(entries.filter((e) => e.url.endsWith("/events/soon")).length, 1);
  });

  test("the pages that show the listings take the newest listing's date; no page gets a made-up or future one", () => {
    const dated = (at: Date, list = catalog) =>
      new Map(sitemapEntries(list, ORIGIN, at).map((e) => [e.url.slice(ORIGIN.length), e.lastModified?.toISOString().slice(0, 10)]));
    const now = dated(AT);
    assert.equal(now.get("/"), "2026-10-19");
    assert.equal(now.get("/opportunities"), "2026-10-19");
    assert.equal(now.get("/about"), undefined);
    assert.equal(dated(AT, []).get("/"), undefined);
    // Listing pages changed on Dec 20, 2026: an older check moves up to that day, a newer one stays.
    const jan = [makeOngoing({ id: "older", lastVerifiedAt: "2026-12-10" }), makeOngoing({ id: "newer", lastVerifiedAt: "2026-12-28" })];
    const later = dated(new Date("2027-01-02T12:00:00Z"), jan);
    assert.deepEqual([later.get("/events/older"), later.get("/events/newer"), later.get("/")], ["2026-12-20", "2026-12-28", "2026-12-28"]);
  });

  test("every URL is absolute, on the site, and unique; dates come from the last verification", () => {
    const entries = sitemapEntries(CATALOG, ORIGIN, new Date("2026-11-01T12:00:00Z"));
    assert.ok(entries.length > 2);
    for (const e of entries) assert.ok(e.url.startsWith(`${ORIGIN}/`) && !/[?#\s]/.test(e.url), e.url);
    assert.equal(new Set(entries.map((e) => e.url)).size, entries.length);
    const soon = sitemapEntries(catalog, ORIGIN, AT).find((e) => e.url.endsWith("/soon"));
    assert.equal(soon?.lastModified?.toISOString(), "2026-10-19T12:00:00.000Z");
  });

  test("the build time comes from the build, with a safe fallback", () => {
    assert.equal(buildTime({ BUILD_TIME: "2026-11-14T10:00:00.000Z" }).toISOString(), "2026-11-14T10:00:00.000Z");
    assert.ok(!Number.isNaN(buildTime({ BUILD_TIME: "garbage" }).getTime()));
    assert.ok(!Number.isNaN(buildTime({}).getTime()));
  });
});

describe("search metadata", () => {
  const AT = new Date("2026-10-20T12:00:00Z");

  test("the Search Console token comes only from GOOGLE_SITE_VERIFICATION, and only when it looks like one", () => {
    const token = "AbCdEf0123456789_-xyzAbCdEf0123456789xyzAB";
    assert.equal(googleSiteVerification({}), null);
    assert.equal(googleSiteVerification({ GOOGLE_SITE_VERIFICATION: token }), token);
    // Pasting the whole tag from Search Console works too.
    assert.equal(googleSiteVerification({ GOOGLE_SITE_VERIFICATION: `<meta name="google-site-verification" content="${token}" />` }), token);
    for (const bad of ["short", "has spaces in it which tokens never do", '"><script>alert(1)</script>', "x".repeat(150)]) {
      assert.equal(googleSiteVerification({ GOOGLE_SITE_VERIFICATION: bad }), null, bad);
    }
  });

  test("page metadata: canonical and preview URLs on the production site, previews complete, noindex when asked", () => {
    const m = pageMetadata({ title: "Volunteer hours", description: "d", path: "/hours", index: false });
    assert.equal(m.alternates?.canonical, "https://volunlocate.vercel.app/hours");
    assert.deepEqual(m.robots, { index: false, follow: true });
    const og = m.openGraph as Record<string, unknown>;
    assert.equal(og.url, "https://volunlocate.vercel.app/hours");
    assert.equal(og.title, "Volunteer hours | VolunLocate");
    assert.equal(og.siteName, "VolunLocate");
    const home = pageMetadata({ description: "d", path: "/" });
    assert.equal(home.robots, undefined, "public pages are indexable");
    assert.equal((home.openGraph as Record<string, unknown>).title, "VolunLocate | Student Volunteer Opportunities in Alpharetta & North Atlanta");
    const withImage = pageMetadata({ title: "t", description: "d", path: "/events/x", image: { url: "https://example.org/a.jpg", alt: "A photo" } });
    assert.deepEqual((withImage.openGraph as Record<string, unknown>).images, [{ url: "https://example.org/a.jpg", alt: "A photo" }]);
    assert.equal((withImage.twitter as Record<string, unknown>).card, "summary_large_image");
  });

  test("listing descriptions state when, where (in the listing's own location tier) and who, and nothing about openings", () => {
    const event = makeEvent({ id: "e", title: "Creek Cleanup", summary: "Pick up litter along the creek.", city: "Roswell", venueName: "Big Creek Park", locationPrecision: "place" });
    assert.equal(listingDescription(event), "Saturday, October 24, 2026 · Big Creek Park, Roswell · Example Org. Pick up litter along the creek.".replace("Example Org", event.organizer));
    const approximate = makeEvent({ locationPrecision: "area", city: "Peoplestown, Atlanta", locationSource: "the center of x", venueName: null });
    assert.match(listingDescription(approximate), / · Peoplestown, Atlanta \(approximate location\) · /);
    const unannounced = makeEvent({ locationPrecision: "undisclosed", lat: null, lng: null, city: "Usually inside I-285", locationNote: "n", venueName: null });
    assert.match(listingDescription(unannounced), / · location shared after sign-up \(usually inside I-285\) · /);
    assert.match(listingDescription(makeOngoing({})), /^Ongoing volunteer role · /);
    assert.match(listingDescription(makeEvent({ isCancelled: true })), /^Cancelled\. /);
    for (const o of CATALOG) assert.doesNotMatch(listingDescription(o), /\b(spots? (left|open)|sign-up open|openings available)\b/i, o.id);
  });

  test("every listing has a unique page title and description; a series gets one title per date", () => {
    const titles = CATALOG.map(listingTitle);
    assert.equal(new Set(titles).size, titles.length, titles.filter((t, i) => titles.indexOf(t) !== i).join(" | "));
    const descriptions = CATALOG.map(listingDescription);
    assert.equal(new Set(descriptions).size, descriptions.length);
    assert.equal(listingTitle(makeEvent({ title: "Creek Cleanup" })), "Creek Cleanup, Sat, Oct 24 · Trail Friends");
    assert.equal(listingTitle(makeOngoing({ title: "Pantry Helper" })), "Pantry Helper · Trail Friends");
    // When the venue is the organizer, the name isn't repeated.
    assert.doesNotMatch(listingDescription(makeEvent({ venueName: "Trail Friends", locationPrecision: "place" })), /Trail Friends.*Trail Friends/);
  });

  test("a listing leaves search results once the site stops showing it", () => {
    assert.equal(isIndexable(makeEvent({}), AT), true);
    assert.equal(isIndexable(makeEvent({ startsAt: "2026-10-10T13:00:00.000Z", endsAt: "2026-10-10T15:00:00.000Z" }), AT), false);
    assert.equal(isIndexable(makeOngoing({ lastVerifiedAt: "2026-06-01" }), AT), false);
  });

  test("Event structured data only for dated events at an exact address or named venue, from the listing's own fields", () => {
    const url = "https://volunlocate.vercel.app/events/e";
    const atAddress = makeEvent({ id: "e", address: "5343 Roberts Dr, Dunwoody, GA 30338", venueName: "Dunwoody Nature Center", city: "Dunwoody", zip: "30338", locationPrecision: "address" });
    const ld = eventJsonLd(atAddress, url)!;
    assert.equal(ld["@type"], "Event");
    assert.equal(ld.startDate, atAddress.startsAt);
    assert.equal(ld.endDate, atAddress.endsAt);
    assert.equal(ld.url, url);
    assert.equal(ld.eventStatus, "https://schema.org/EventScheduled");
    assert.deepEqual((ld.location as Record<string, unknown>).address, "5343 Roberts Dr, Dunwoody, GA 30338");
    for (const absent of ["offers", "performer", "isAccessibleForFree", "maximumAttendeeCapacity"]) assert.ok(!(absent in ld), absent);
    // A venue without a street address: only its city and ZIP, as stated.
    const venue = eventJsonLd(makeEvent({ address: null, venueName: "Grant Park", city: "Atlanta", zip: null, locationPrecision: "place" }), url)!;
    assert.deepEqual((venue.location as Record<string, unknown>).address, { "@type": "PostalAddress", addressLocality: "Atlanta", addressCountry: "US" });
    // No time announced: the date only.
    assert.match(String(eventJsonLd(makeEvent({ timeConfirmed: false }), url)!.startDate), /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(eventJsonLd(makeEvent({ timeConfirmed: false }), url)!.endDate, undefined);
    assert.equal(eventJsonLd(makeEvent({ isCancelled: true }), url)!.eventStatus, "https://schema.org/EventCancelled");
    // Never for approximate, unannounced or multi-site locations, or ongoing roles.
    assert.equal(eventJsonLd(makeEvent({ locationPrecision: "area", locationSource: "x" }), url), null);
    assert.equal(eventJsonLd(makeEvent({ locationPrecision: "undisclosed", lat: null, lng: null, locationNote: "n" }), url), null);
    assert.equal(eventJsonLd(makeEvent({ locationPrecision: "multiple", lat: null, lng: null }), url), null);
    assert.equal(eventJsonLd(makeOngoing({}), url), null);
  });

  test("structured data can't break out of its script tag, and names the site", () => {
    const evil = eventJsonLd(makeEvent({ title: "</script><script>alert(1)</script>" }), "https://volunlocate.vercel.app/events/x")!;
    assert.doesNotMatch(serializeJsonLd(evil), /<\/?script/i);
    const site = websiteJsonLd("https://volunlocate.vercel.app");
    assert.deepEqual([site["@type"], site.name, site.url], ["WebSite", "VolunLocate", "https://volunlocate.vercel.app/"]);
  });

  test("organizer.url comes only from the verified organizer registry", () => {
    const url = "https://volunlocate.vercel.app/events/e";
    const unknown = eventJsonLd(makeEvent({ organizer: "Trail Friends" }), url)!;
    assert.deepEqual(unknown.organizer, { "@type": "Organization", name: "Trail Friends" }, "no URL guessed for an organizer that isn't registered");
    const known = eventJsonLd(makeEvent({ organizer: "Trees Atlanta" }), url)!;
    assert.deepEqual(known.organizer, { "@type": "Organization", name: "Trees Atlanta", url: "https://www.treesatlanta.org/" });
    // Every marked real listing whose organizer is registered carries exactly that URL.
    for (const o of LISTINGS) {
      const ld = eventJsonLd(o, url);
      if (!ld) continue;
      const registered = ORGANIZER_WEBSITES.find((w) => w.organizer === o.organizer)?.url;
      assert.equal((ld.organizer as Record<string, unknown>).url, registered, o.id);
    }
  });

  test("each registered organizer website is a verified https homepage on the domain of its listings' official pages", () => {
    assert.equal(new Set(ORGANIZER_WEBSITES.map((w) => w.organizer)).size, ORGANIZER_WEBSITES.length, "one entry per organizer");
    const bare = (host: string) => host.replace(/^www\./, "");
    for (const w of ORGANIZER_WEBSITES) {
      const u = new URL(w.url);
      assert.equal(u.protocol, "https:", w.organizer);
      assert.ok(u.pathname === "/" && !u.search && !u.hash && !u.username, `${w.organizer}: the homepage itself`);
      assert.match(w.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, w.organizer);
      assert.ok(!Number.isNaN(Date.parse(w.verifiedAt)) && Date.parse(w.verifiedAt) <= Date.now(), `${w.organizer}: a real, past check date`);
      assert.ok(w.evidence.trim().length > 40, `${w.organizer}: evidence recorded`);
      const hosts = LISTINGS.filter((o) => o.organizer === w.organizer).map((o) => bare(new URL(o.sourceUrl).hostname));
      assert.ok(hosts.length > 0, `${w.organizer}: matches a listing's organizer exactly`);
      assert.ok(hosts.includes(bare(u.hostname)), `${w.organizer}: ${u.hostname} is the domain its listings were verified on (${[...new Set(hosts)].join(", ")})`);
    }
  });

  test("offers and performer are never generated for our volunteer opportunities", () => {
    // See eventJsonLd: a volunteer sign-up isn't a ticket offer, and a workday has no performer.
    let marked = 0;
    for (const o of [...LISTINGS, makeEvent({}), makeEvent({ isCancelled: true }), makeEvent({ timeConfirmed: false })]) {
      const ld = eventJsonLd(o, `https://volunlocate.vercel.app/events/${o.id}`);
      if (!ld) continue;
      marked++;
      const json = serializeJsonLd(ld);
      for (const field of ["offers", "performer", "Offer", "price", "PerformingGroup"]) assert.ok(!json.includes(`"${field}"`), `${o.id}: ${field}`);
    }
    assert.ok(marked > 3, "the check covers real marked listings");
  });

  test("Community Action Crew listings keep their pages but get no Event structured data", () => {
    // The series is monthly, so discovery adds new dates and removes ended ones: the
    // rule is checked on every one the data holds this week, however many that is
    // (pinning a fixed list of IDs failed the Dec 7 discovery run when a new date
    // appeared), plus one built here, so it's always exercised even with none current.
    const isCrew = (o: { organizer: string; title: string }) =>
      o.organizer === "Keep Forsyth County Beautiful" && /^Community Action Crew\b/i.test(o.title);
    const sample = makeEvent({
      id: "keep-forsyth-county-beautiful-community-action-crew-litter-cleanup-2026-10-24",
      organizer: "Keep Forsyth County Beautiful",
      title: "Community Action Crew Litter Cleanup",
      locationPrecision: "place",
      venueName: "KFCB Office",
    });
    const listings = [...LISTINGS, sample];
    const crew = listings.filter(isCrew);
    assert.ok(crew.includes(sample) && crew.length >= 1);
    const sitemap = sitemapEntries(listings, "https://volunlocate.vercel.app", AT).map((e) => e.url);
    for (const o of crew) {
      assert.equal(eventJsonLd(o, "https://volunlocate.vercel.app/events/x"), null, o.id);
      assert.match(eventMarkupExclusion(o)!, /high-school students/);
      // Still listed, indexed and in the sitemap while it's current: only the markup is left out.
      if (isCurrent(o, AT)) {
        assert.equal(isIndexable(o, AT), true, `${o.id} is still listed and indexed`);
        assert.ok(sitemap.some((u) => u.endsWith(`/events/${o.id}`)), `${o.id} is still in the sitemap`);
      }
    }
    // Only that series: another KFCB event, or another organizer's "Community Action Crew", is unaffected.
    const place = { locationPrecision: "place" as const, venueName: "KFCB Office" };
    assert.ok(eventJsonLd(makeEvent({ ...place, organizer: "Keep Forsyth County Beautiful", title: "The Great FoCo Cleanup" }), "https://x/"));
    assert.ok(eventJsonLd(makeEvent({ ...place, organizer: "Trail Friends", title: "Community Action Crew Cleanup" }), "https://x/"));
    assert.equal(EVENT_MARKUP_EXCLUSIONS.length, 1);
  });

  test("every catalog listing gets accurate structured data or none", () => {
    for (const o of CATALOG) {
      const ld = eventJsonLd(o, `https://volunlocate.vercel.app/events/${o.id}`);
      if (!ld) continue;
      assert.equal(ld.name, o.title, o.id);
      assert.ok(o.kind === "event" && (o.locationPrecision === "address" || o.locationPrecision === "place"), o.id);
      const geo = (ld.location as Record<string, Record<string, number>>).geo;
      assert.deepEqual([geo.latitude, geo.longitude], [o.lat, o.lng], o.id);
    }
  });
});

describe("launch basics", () => {
  test("the home page names the site, with the host as Google's recommended last fallback", async () => {
    const { websiteJsonLd: ld } = await import("@/lib/seo");
    const data = ld("https://volunlocate.vercel.app");
    assert.equal(data.name, "VolunLocate");
    assert.deepEqual(data.alternateName, ["Volun Locate", "volunlocate.vercel.app"]);
    assert.equal(data.url, "https://volunlocate.vercel.app/");
  });

  test("problem reports are off until REPORT_EMAIL is set, and only a plain address is used", async () => {
    const { reportEmail, reportHref } = await import("@/config/site-url");
    assert.equal(reportEmail({}), null);
    for (const bad of ["not an email", "a@b", "x@y.com<script>", "\"x\"@y.com"]) assert.equal(reportEmail({ REPORT_EMAIL: bad }), null, bad);
    assert.equal(reportEmail({ REPORT_EMAIL: " hello@example.org " }), "hello@example.org");
    assert.equal(reportHref({ title: "T", url: "https://x/events/t" }, {}), null);
    const href = reportHref({ title: "Creek & Cleanup", url: "https://x/events/t" }, { REPORT_EMAIL: "hello@example.org" })!;
    assert.match(href, /^mailto:hello@example\.org\?subject=Problem%20with%20a%20listing%3A%20Creek%20%26%20Cleanup&body=Listing%3A%20https%3A%2F%2Fx%2Fevents%2Ft/);
  });

  test("the Privacy and Terms pages are linked from the footer, and the ZIP field links to Privacy", () => {
    const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    const footer = read("src/components/footer.tsx");
    assert.match(footer, /href="\/privacy"/);
    assert.match(footer, /href="\/terms"/);
    assert.match(read("src/components/zip-search.tsx"), /href="\/privacy"/);
  });

  // 19 of 29 listings were in the daily check on 2026-12-22; some sites don't allow automated visits.
  test("the site doesn't claim that every listing is checked daily", () => {
    for (const path of ["src/components/explorer.tsx", "src/components/footer.tsx", "src/app/about/page.tsx"]) {
      assert.doesNotMatch(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), /checked daily|re-reads those/, path);
    }
  });

  test("the About page is linked from the footer and in the sitemap", () => {
    const footer = readFileSync(new URL("../src/components/footer.tsx", import.meta.url), "utf8");
    assert.match(footer, /href="\/about"/);
    assert.ok(sitemapEntries([], "https://volunlocate.vercel.app", AT_ABOUT).some((e) => e.url === "https://volunlocate.vercel.app/about"));
  });
});
const AT_ABOUT = new Date("2026-11-28T12:00:00Z");
describe("All opportunities page", () => {
  test("is linked from the footer and in the sitemap", () => {
    const footer = readFileSync(new URL("../src/components/footer.tsx", import.meta.url), "utf8");
    assert.match(footer, /href="\/opportunities"/);
    assert.ok(sitemapEntries([], "https://volunlocate.vercel.app", AT_ABOUT).some((e) => e.url === "https://volunlocate.vercel.app/opportunities"));
  });

  test("links every current listing: the sitemap's, plus later dates of a repeating event", () => {
    const origin = "https://volunlocate.vercel.app";
    const repeats = LISTINGS.filter((o) => isIndexable(o, AT_ABOUT) && canonicalListing(o, LISTINGS, AT_ABOUT).id !== o.id);
    const inSitemap = sitemapEntries(LISTINGS, origin, AT_ABOUT)
      .map((e) => e.url)
      .filter((u) => u.includes("/events/"))
      .concat(repeats.map((o) => `${origin}/events/${encodeURIComponent(o.id)}`))
      .sort();
    const inDirectory = directoryGroups(LISTINGS, AT_ABOUT)
      .flatMap((g) => g.items)
      .map((o) => `${origin}/events/${encodeURIComponent(o.id)}`)
      .sort();
    assert.ok(inDirectory.length > 0);
    assert.deepEqual(inDirectory, inSitemap);
  });

  test("puts dated events first by start time, then ongoing roles by title", () => {
    const later = makeEvent({ id: "later", category: "hunger", startsAt: "2026-12-10T14:00:00Z", endsAt: "2026-12-10T16:00:00Z" });
    const sooner = makeEvent({ id: "sooner", category: "hunger", startsAt: "2026-12-01T14:00:00Z", endsAt: "2026-12-01T16:00:00Z" });
    const role = makeOngoing({ id: "role", category: "hunger" });
    const groups = directoryGroups([role, later, sooner], AT_ABOUT);
    assert.deepEqual(groups.map((g) => g.id), ["hunger"]);
    assert.deepEqual(groups[0].items.map((o) => o.id), ["sooner", "later", "role"]);
  });
});

describe("home page HTML", () => {
  test("the prerendered results are real listings, not a skeleton", () => {
    const page = readFileSync("src/app/page.tsx", "utf8");
    assert.match(page, /<ExplorerStatic builtAt=\{buildTime\(\)\} \/>/);
    const results = readFileSync("src/components/explorer-static.tsx", "utf8");
    assert.match(results, /href=\{`\/events\/\$\{event\.id\}`\}/);
    assert.doesNotMatch(results, /useNow|useSearchParams/, "anything that waits for the browser would leave the HTML empty again");
  });
});

describe("partners", () => {
  test("only organizations that agreed are partners, each named exactly as its listings name it", () => {
    assert.deepEqual(PARTNERS.map((p) => p.organizer), ["LifeLine Animal Project"], "add one here only once it agrees in writing");
    for (const p of PARTNERS) {
      assert.match(p.since, /^\d{4}-\d{2}-\d{2}$/, p.organizer);
      assert.ok(LISTINGS.some((o) => o.organizer === p.organizer), `${p.organizer}: matches a listing's organizer exactly`);
    }
    // Trees Atlanta was asked about a photo; that isn't a partnership.
    assert.equal(isPartner("Trees Atlanta"), false);
  });
});
