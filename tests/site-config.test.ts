import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { IMAGE_SOURCES } from "@/config/image-sources";
import { contentSecurityPolicy, securityHeaders } from "@/config/security-headers";
import { absoluteUrl, siteUrl } from "@/config/site-url";
import { CATALOG } from "@/data/catalog";
import { buildTime, sitemapEntries } from "@/lib/seo";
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
    // No third-party hosts anywhere: no analytics, no CDNs, no remote images.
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
  test("nothing is made up when it isn't configured", () => {
    assert.equal(siteUrl({}), null);
    assert.equal(siteUrl({ SITE_URL: "  " }), null);
    assert.equal(absoluteUrl("/hours", {}), null);
  });

  test("SITE_URL is used as an origin, without a trailing slash", () => {
    assert.equal(siteUrl({ SITE_URL: "https://volunlocate.example/" }), "https://volunlocate.example");
    assert.equal(absoluteUrl("/events/x", { SITE_URL: "https://volunlocate.example" }), "https://volunlocate.example/events/x");
    assert.equal(absoluteUrl("hours", { SITE_URL: "https://volunlocate.example" }), "https://volunlocate.example/hours");
  });

  test("anything that isn't a plain https origin is ignored", () => {
    for (const bad of ["http://volunlocate.example", "volunlocate.example", "https://volunlocate.example/app", "https://user:pw@volunlocate.example", "javascript:alert(1)", "https://volunlocate.example/?x=1"]) {
      assert.equal(siteUrl({ SITE_URL: bad }), null, bad);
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

  test("lists the explorer, the hour tracker and listings that are still shown", () => {
    const urls = sitemapEntries(catalog, ORIGIN, AT).map((e) => e.url);
    assert.deepEqual(urls, [`${ORIGIN}/`, `${ORIGIN}/hours`, `${ORIGIN}/events/soon`, `${ORIGIN}/events/role`]);
  });

  test("ended events, stale roles and the Saved page are never listed", () => {
    const urls = sitemapEntries(catalog, ORIGIN, AT).map((e) => e.url);
    for (const absent of ["ended", "stale", "saved"]) assert.ok(!urls.some((u) => u.includes(absent)), absent);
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
