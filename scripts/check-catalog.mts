// Catalog report: errors that must be fixed, plus gaps worth filling.
//
//   npm run catalog:check            # data checks only
//   npm run catalog:check -- --links # also request every signup, source and image URL
//                                    # (only where robots.txt and the documented exceptions allow)
//
// Exits with status 1 when there are errors (malformed listings, broken links).
// Ended events and listings past their re-verification date are already hidden on
// the site, so they're reported under "Needs review" without failing the check
// (the daily automatic check would otherwise fail every time an event passes).
// Pass --strict to treat them as errors.

import { getEvents } from "@/lib/events";
import { EXCLUSIONS } from "@/data/catalog-exclusions";
import { availabilityView } from "@/lib/availability";
import { ROBOTS_EXCEPTIONS } from "@/data/source-checks";
import { catalogProblems } from "@/lib/catalog-rules";
import { PoliteFetcher } from "@/lib/source-check/fetcher";
import { checkLinks } from "@/lib/source-check/links";
import { isCurrent, REVERIFY_AFTER_DAYS } from "@/lib/opportunities";

// The catalog as the site shows it, with the automatic checker's confirmations applied.
const CATALOG = getEvents();
const now = new Date();
const strict = process.argv.includes("--strict");
const errors: string[] = [];
const review: string[] = [];
const gaps: string[] = [];

for (const problem of catalogProblems(CATALOG)) errors.push(problem);

for (const o of CATALOG) {
  const label = `${o.id} (${o.organizer})`;
  if (!isCurrent(o, now)) {
    (strict ? errors : review).push(
      o.kind === "event"
        ? `${label}: event has ended; remove it`
        : `${label}: not re-verified in ${REVERIFY_AFTER_DAYS} days; re-check the source and update lastVerifiedAt`,
    );
  }
  if (o.isCancelled) gaps.push(`${label}: marked cancelled; remove it once its date passes`);
  if (!o.image) gaps.push(`${label}: no verified photo (category artwork shown)`);
  if (o.minAge === null && o.maxAge === null && o.recommendedMinAge === null) {
    gaps.push(`${label}: no minimum age stated${o.ageNote ? " (age note only)" : ""}`);
  }
  if (o.locationPrecision === "area") gaps.push(`${label}: approximate location`);
  if (o.kind === "event" && !o.timeConfirmed) gaps.push(`${label}: time not announced`);
  const availability = availabilityView(o, now);
  if (availability.outdated) {
    gaps.push(`${label}: availability check from ${o.availability.checkedAt} is outdated; re-check the sign-up page`);
  } else if (availability.status !== "open") {
    gaps.push(`${label}: availability "${availability.status}": ${availability.detail}`);
  }
  const ageDays = o.lastVerifiedAt ? (now.getTime() - Date.parse(o.lastVerifiedAt)) / 86_400_000 : Infinity;
  if (ageDays > 30) gaps.push(`${label}: last verified ${Math.floor(ageDays)} days ago`);
}

// Link checks use the same polite fetcher, robots.txt rules and documented source
// exceptions as the daily automatic check (src/lib/source-check/links.ts).
async function runLinkCheck() {
  const fetcher = new PoliteFetcher({
    userAgent: "VolunLocateBot/1.0 (student volunteer finder; link check)",
    robotsExceptions: ROBOTS_EXCEPTIONS,
  });
  const report = await checkLinks(CATALOG, fetcher);
  for (const url of report.ok) console.log(`  ok    ${url}`);
  for (const line of report.skipped) console.log(`  skip  ${line}`);
  for (const line of report.warnings) gaps.push(`link: ${line}`);
  errors.push(...report.errors);
  const total = report.ok.length + report.skipped.length + report.warnings.length + report.errors.length;
  console.log(
    `Checked ${total - report.skipped.length} of ${total} unique URLs (${report.skipped.length} skipped under robots.txt).\n`,
  );
}

if (process.argv.includes("--links")) await runLinkCheck();

const events = CATALOG.filter((o) => o.kind === "event").length;
const organizers = new Set(CATALOG.map((o) => o.organizer));
console.log(
  `${CATALOG.length} listings (${events} dated events, ${CATALOG.length - events} ongoing roles) from ${organizers.size} organizations; ` +
    `${CATALOG.filter((o) => o.image).length} with photos; ` +
    `${CATALOG.filter((o) => availabilityView(o, now).status === "open").length} with sign-up confirmed open. ` +
    `${EXCLUSIONS.length} candidates excluded (see catalog-exclusions.ts).\n`,
);
if (review.length) console.log(`Needs review (${review.length}):\n${review.map((r) => `  ! ${r}`).join("\n")}\n`);
if (gaps.length) console.log(`Gaps (${gaps.length}):\n${gaps.map((g) => `  - ${g}`).join("\n")}\n`);
if (errors.length) {
  console.log(`Errors (${errors.length}):\n${errors.map((e) => `  ✗ ${e}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("No errors.");
}
