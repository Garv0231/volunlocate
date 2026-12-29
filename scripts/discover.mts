// Automatic discovery: looks for volunteer opportunities that aren't listed yet on
// the official pages in src/data/discovery-sources.ts (only where robots.txt
// permits), validates each find, and proposes the ones that pass.
//
//   npm run catalog:discover                  # read the sources and print the report (changes nothing)
//   npm run catalog:discover -- --write       # also update src/data/collected.json and discovery-state.json
//   npm run catalog:discover -- --write --report out.md --summary out.json --commit-message msg.txt
//
// RUN_URL, when set, is added to the commit message so each commit links its run.
//
// It never edits the curated catalog, never marks sign-up as open, and never
// removes a listing because a source failed. See docs/maintaining.md "Automatic discovery".

import { readFileSync, writeFileSync } from "node:fs";
import { CATALOG } from "@/data/catalog";
import { IGNORED } from "@/data/discovery-ignore";
import { DISCOVERY_TIME_ZONE, ROLE_WATCHES, SOURCES } from "@/data/discovery-sources";
import { ROBOTS_EXCEPTIONS } from "@/data/source-checks";
import { catalogProblems } from "@/lib/catalog-rules";
import { runDiscovery } from "@/lib/discovery/pipeline";
import { buildDiscoveryReport, discoveryCommitMessage, summarize } from "@/lib/discovery/report";
import type { CollectedFile, DiscoveryState } from "@/lib/discovery/types";
import { PoliteFetcher } from "@/lib/source-check/fetcher";

const COLLECTED_PATH = new URL("../src/data/collected.json", import.meta.url);
const STATE_PATH = new URL("../src/data/discovery-state.json", import.meta.url);
const USER_AGENT = "VolunLocateBot/1.0 (student volunteer finder; looks for new volunteer events once a week)";

function argValue(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}
const serialize = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

const collectedBefore = readFileSync(COLLECTED_PATH, "utf8");
const stateBefore = readFileSync(STATE_PATH, "utf8");
const now = new Date();
const fetcher = new PoliteFetcher({ userAgent: USER_AGENT, robotsExceptions: ROBOTS_EXCEPTIONS });
const previousState = JSON.parse(stateBefore) as DiscoveryState;

const result = await runDiscovery({
  sources: SOURCES,
  watches: ROLE_WATCHES,
  ignore: IGNORED,
  getter: fetcher,
  curated: CATALOG,
  collected: JSON.parse(collectedBefore) as CollectedFile,
  state: previousState,
  now,
  timeZone: DISCOVERY_TIME_ZONE,
});

// A last line of defense: nothing is written unless the combined catalog still
// passes every data-quality rule.
const problems = catalogProblems([...CATALOG, ...result.collected.listings.map((e) => e.listing)]);
if (problems.length) {
  console.error(`Discovery produced listings that break the catalog rules; nothing was written:\n${problems.map((p) => `  ✗ ${p}`).join("\n")}`);
  process.exit(1);
}

const report = buildDiscoveryReport(result, previousState, now, DISCOVERY_TIME_ZONE);
const collectedAfter = serialize(result.collected);
const stateAfter = serialize(result.state);
const changed = collectedAfter !== collectedBefore || stateAfter !== stateBefore;
if (changed && process.argv.includes("--write")) {
  writeFileSync(COLLECTED_PATH, collectedAfter);
  writeFileSync(STATE_PATH, stateAfter);
}

console.log(report);
const reportPath = argValue("--report");
if (reportPath) writeFileSync(reportPath, report);
const summaryPath = argValue("--summary");
if (summaryPath) {
  const summary = summarize(result, now);
  // `actions` is what keeps the review issue open (see reviewItemCount in github-sync.ts).
  writeFileSync(summaryPath, JSON.stringify({ ...summary, actions: summary.review + summary.sourcesNeedingAttention, changed }));
}
const messagePath = argValue("--commit-message");
if (messagePath) writeFileSync(messagePath, discoveryCommitMessage(result, DISCOVERY_TIME_ZONE, process.env.RUN_URL || undefined));
console.log(changed ? "collected.json or discovery-state.json has updates." : "No changes to collected.json or discovery-state.json.");
