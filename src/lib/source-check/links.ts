import type { FetchFailureKind, FetchOutcome } from "@/lib/source-check/fetcher";
import type { Opportunity } from "@/lib/types";

// `npm run links:check` (weekly, .github/workflows/link-check.yml) and
// `npm run catalog:check -- --links`: request every sign-up, source and photo URL
// through the same polite fetcher as the daily check, so robots.txt and the
// documented source exceptions (src/data/source-checks.ts) apply to it too.

export interface LinkGetter {
  get(url: string, options?: { expect?: "page" | "image" }): Promise<FetchOutcome>;
}

type LinkKind = "signup" | "source" | "image" | "photo source";

export interface LinkReport {
  ok: string[];
  /** Not requested: robots.txt (or a too-long Crawl-delay) doesn't allow it. Verify by hand. */
  skipped: string[];
  /** Requested, but the site wouldn't let us check (anti-bot page, 401/403, 429). Not evidence the link is broken. */
  warnings: string[];
  /** Broken: HTTP errors, wrong content, bad redirects, network failures. */
  errors: string[];
}

const SKIPPED: FetchFailureKind[] = ["robots-disallowed"];
const WARNINGS: FetchFailureKind[] = ["blocked", "rate-limited"];

/** Every unique URL in the catalog, with the listings and roles that use it. */
export function collectLinks(catalog: Opportunity[]): Map<string, { users: string[]; image: boolean }> {
  const urls = new Map<string, { users: string[]; image: boolean }>();
  for (const o of catalog) {
    const links: [LinkKind, string | undefined][] = [
      ["signup", o.signup.url],
      ["source", o.sourceUrl],
      ["image", o.image?.url],
      ["photo source", o.image?.sourceUrl],
    ];
    for (const [kind, url] of links) {
      if (!url) continue;
      const entry = urls.get(url) ?? { users: [], image: false };
      entry.users.push(`${o.id} ${kind}`);
      entry.image ||= kind === "image";
      urls.set(url, entry);
    }
  }
  return urls;
}

export async function checkLinks(catalog: Opportunity[], getter: LinkGetter): Promise<LinkReport> {
  const report: LinkReport = { ok: [], skipped: [], warnings: [], errors: [] };
  for (const [url, { users, image }] of collectLinks(catalog)) {
    const used = `(used by ${users.join(", ")})`;
    const result = await getter.get(url, { expect: image ? "image" : "page" });
    if (result.ok) {
      report.ok.push(result.redirects.length ? `${url} → ${result.finalUrl}` : url);
    } else if (SKIPPED.includes(result.kind)) {
      report.skipped.push(`${url}: ${result.message}; verify by hand ${used}`);
    } else if (WARNINGS.includes(result.kind)) {
      report.warnings.push(`${url}: couldn't check (${result.message}) ${used}`);
    } else {
      report.errors.push(`${url}: ${result.message} ${used}`);
    }
  }
  return report;
}

/** The weekly link check's report: broken links first, then what couldn't be checked. */
export function buildLinkReport(report: LinkReport, now: Date): string {
  const { ok, skipped, warnings, errors } = report;
  const list = (lines: string[], none: string) => (lines.length ? lines.map((l) => `- ${l}`).join("\n") : `_${none}_`);
  return [
    `## Link check, ${now.toISOString().replace(/\.\d+Z$/, "Z")}`,
    "",
    `${ok.length} of ${ok.length + skipped.length + warnings.length + errors.length} links work; ${errors.length} broken; ${warnings.length + skipped.length} couldn't be checked.`,
    "",
    `### Broken (${errors.length})`,
    "",
    list(errors, "None."),
    "",
    `### Couldn't check (${warnings.length + skipped.length})`,
    "",
    "The site doesn't allow automated visits, so these aren't known to be broken. Open them by hand now and then.",
    "",
    list([...warnings, ...skipped], "None."),
    "",
  ].join("\n");
}
