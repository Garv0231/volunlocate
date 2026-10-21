// Catalog report: errors that must be fixed, plus gaps worth filling.
//
//   npm run catalog:check            # data checks only
//   npm run catalog:check -- --links # also request every signup, source and image URL
//
// Exits with status 1 when there are errors (malformed listings, broken links).
// Ended events and listings past their re-verification date are already hidden on
// the site, so they're reported under "Needs review" without failing the check
// (the daily automatic check would otherwise fail every time an event passes).
// Pass --strict to treat them as errors.

import { getEvents } from "@/lib/events";
import { EXCLUSIONS } from "@/data/catalog-exclusions";
import { availabilityView } from "@/lib/availability";
import { catalogProblems } from "@/lib/catalog-rules";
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

// VolunteerHub's robots.txt disallows automated requests to its /vv2/ pages, so
// those links are verified by hand (they're copied from each organization's site).
const ROBOTS_DISALLOWED = [/^https:\/\/[a-z0-9-]+\.volunteerhub\.com\/vv2\//];

async function checkLinks() {
  const urls = new Map<string, string[]>();
  for (const o of CATALOG) {
    for (const [kind, url] of [
      ["signup", o.signup.url],
      ["source", o.sourceUrl],
      ["image", o.image?.url],
      ["photo source", o.image?.sourceUrl],
    ] as const) {
      if (!url) continue;
      urls.set(url, [...(urls.get(url) ?? []), `${o.id} ${kind}`]);
    }
  }
  let checked = 0;
  for (const [url, users] of urls) {
    if (ROBOTS_DISALLOWED.some((re) => re.test(url))) {
      console.log(`  skip  ${url} (robots.txt disallows automated requests; verify by hand)`);
      continue;
    }
    try {
      const res = await fetch(url, {
        redirect: "follow",
        headers: { "User-Agent": "VolunLocate-linkcheck/1.0 (student volunteer finder)" },
        signal: AbortSignal.timeout(20_000),
      });
      checked++;
      const type = res.headers.get("content-type") ?? "";
      const isImage = users.some((u) => u.endsWith(" image"));
      if (!res.ok || (isImage && !type.startsWith("image/"))) {
        errors.push(`${url}: HTTP ${res.status} ${type} (used by ${users.join(", ")})`);
      } else {
        console.log(`  ok    ${res.status} ${url}`);
      }
      await res.body?.cancel();
    } catch (error) {
      errors.push(`${url}: ${(error as Error).message} (used by ${users.join(", ")})`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  console.log(`Checked ${checked} of ${urls.size} unique URLs.\n`);
}

if (process.argv.includes("--links")) await checkLinks();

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
