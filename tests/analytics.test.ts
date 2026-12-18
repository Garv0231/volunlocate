import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { contentSecurityPolicy } from "@/config/security-headers";
import { redactPageView } from "@/lib/analytics";

// Vercel Web Analytics (added 2026-12-18): page views only, reduced to the page's
// path, as the About page's "Your privacy" section says.

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("page-view analytics", () => {
  test("only the page's path is sent: no ZIP code, keyword, filters or fragment", () => {
    const base = { type: "pageview" as const };
    assert.deepEqual(
      redactPageView({ ...base, url: "https://volunlocate.vercel.app/?zip=30004&q=tree+planting&cat=animals&age=13&hours=1&page=2" }),
      { ...base, url: "https://volunlocate.vercel.app/" },
    );
    assert.equal(
      redactPageView({ url: "https://volunlocate.vercel.app/events/some-listing?zip=30004#signup" })!.url,
      "https://volunlocate.vercel.app/events/some-listing",
    );
    assert.equal(redactPageView({ url: "https://volunlocate.vercel.app/hours?log=some-listing" })!.url, "https://volunlocate.vercel.app/hours");
    assert.equal(redactPageView({ url: "not a url" }), null, "anything unparseable isn't sent");
  });

  test("it's wired in with the redaction, and only in production builds", () => {
    assert.match(read("src/components/site-analytics.tsx"), /<Analytics beforeSend=\{redactPageView\} \/>/);
    const layout = read("src/app/layout.tsx");
    assert.match(layout, /process\.env\.NODE_ENV === "production" && \(\s*<Suspense fallback=\{null\}>\s*<SiteAnalytics \/>/);
  });

  test("it adds no third-party host to the content policy", () => {
    assert.doesNotMatch(contentSecurityPolicy({ dev: false }), /https?:|vercel-scripts|vercel-insights/);
  });

  test("the About page describes it, and no longer says there are no analytics", () => {
    const about = read("src/app/about/page.tsx");
    assert.doesNotMatch(about, /no analytics/i);
    assert.match(about, /counts page visits with Vercel Web Analytics/);
    assert.match(about, /everything after the\s+&ldquo;\?&rdquo; removed, so your ZIP code, searches and filters aren&apos;t included/);
  });
});
