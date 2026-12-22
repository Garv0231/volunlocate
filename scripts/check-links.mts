// Weekly link check: requests every sign-up, source and photo link on the listings
// the site currently shows, and reports the broken ones. See docs/maintaining.md "Weekly link check".
//
//   npm run links:check                                  # check and print the report
//   npm run links:check -- --report out.md --summary out.json
//
// It changes nothing, and a broken link doesn't fail it: broken links are its
// result (kept in one GitHub issue), while a failed run means the check itself broke.

import { writeFileSync } from "node:fs";
import { ROBOTS_EXCEPTIONS } from "@/data/source-checks";
import { getEvents } from "@/lib/events";
import { isCurrent } from "@/lib/opportunities";
import { PoliteFetcher } from "@/lib/source-check/fetcher";
import { buildLinkReport, checkLinks } from "@/lib/source-check/links";

function argValue(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

const now = new Date();
const fetcher = new PoliteFetcher({
  userAgent: "VolunLocateBot/1.0 (student volunteer finder; link check)",
  robotsExceptions: ROBOTS_EXCEPTIONS,
});
// Ended listings are hidden on the site and their pages often go away, so their links don't matter.
const report = await checkLinks(getEvents().filter((o) => isCurrent(o, now)), fetcher);
const markdown = buildLinkReport(report, now);
console.log(markdown);

const reportPath = argValue("--report");
if (reportPath) writeFileSync(reportPath, markdown);
const summaryPath = argValue("--summary");
if (summaryPath) writeFileSync(summaryPath, `${JSON.stringify({ actions: report.errors.length })}\n`);
