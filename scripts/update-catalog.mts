// Automatic catalog check: visits the official pages each listing depends on
// (only where robots.txt permits), re-confirms facts and availability that the
// pages still state, and reports everything else for a person to review.
//
//   npm run catalog:update                       # check and print the report (changes nothing)
//   npm run catalog:update -- --write            # also update src/data/source-status.json
//   npm run catalog:update -- --write --report out.md --summary out.json --commit-message msg.txt
//
// RUN_URL, when set, is added to the commit message so each commit links its run.
//
// It never changes a date, age, description or link, never removes a listing, and
// never treats a failed request as evidence of anything. Availability is only set
// from the Meals by Grace sign-up calendar, and only when it's unambiguous. See docs/maintaining.md "Automatic checks".

import { readFileSync, writeFileSync } from "node:fs";
import { LISTINGS as CATALOG } from "@/data/listings";
import { ROBOTS_EXCEPTIONS } from "@/data/source-checks";
import { catalogProblems } from "@/lib/catalog-rules";
import { applyChecks, buildReport, catalogCommitMessage, runChecks, serializeStatus } from "@/lib/source-check/checks";
import { PoliteFetcher } from "@/lib/source-check/fetcher";
import { type SourceStatusFile, withSourceStatus } from "@/lib/source-status";

const STATUS_PATH = new URL("../src/data/source-status.json", import.meta.url);
const USER_AGENT = "VolunLocateBot/1.0 (student volunteer finder; checks official pages once a day)";

function argValue(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

const problems = catalogProblems(CATALOG);
if (problems.length) {
  console.error(`The catalog has errors; fix them before running checks:\n${problems.map((p) => `  ✗ ${p}`).join("\n")}`);
  process.exit(1);
}

const before = readFileSync(STATUS_PATH, "utf8");
const previous = JSON.parse(before) as SourceStatusFile;
const now = new Date();
// Documented, path-limited exceptions for sites whose robots.txt can't be read
// because of a specific fault (see src/data/source-checks.ts).
const fetcher = new PoliteFetcher({ userAgent: USER_AGENT, robotsExceptions: ROBOTS_EXCEPTIONS });

const checks = await runChecks(CATALOG, fetcher, now);
const next = applyChecks(CATALOG, previous, checks, now, withSourceStatus);
const report = buildReport(CATALOG, previous, next, checks, now, withSourceStatus);
const after = serializeStatus(next);
const changed = after !== before;

if (changed && process.argv.includes("--write")) writeFileSync(STATUS_PATH, after);

console.log(report.markdown);
const reportPath = argValue("--report");
if (reportPath) writeFileSync(reportPath, report.markdown);
const summaryPath = argValue("--summary");
if (summaryPath) {
  writeFileSync(
    summaryPath,
    JSON.stringify({
      checkedAt: now.toISOString(),
      changed,
      updates: report.updates.length,
      actions: report.actions.length,
      due: report.due.length,
      warnings: report.warnings.length,
    }),
  );
}
const messagePath = argValue("--commit-message");
if (messagePath) writeFileSync(messagePath, catalogCommitMessage(report.updates, process.env.RUN_URL || undefined));
console.log(changed ? "source-status.json has updates." : "No changes to source-status.json.");
