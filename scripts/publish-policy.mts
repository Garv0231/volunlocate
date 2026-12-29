// The publishing policy in shadow mode: compares a bot run's data files with a git
// revision and reports which tier each change is in, and whether the run could
// have been published automatically. It changes nothing and publishes nothing.
// See docs/maintaining.md "Publishing policy".
//
//   node --import ./tests/register.mjs scripts/publish-policy.mts --kind discovery --summary summary.json
//   node --import ./tests/register.mjs scripts/publish-policy.mts --kind catalog --base HEAD --summary summary.json --report policy.md --json policy.json
//
// The files after the run are read from the working tree; the files before it from
// `--base` (default HEAD). `--now` (ISO 8601) sets the time used to decide whether
// an event has ended (default: now).

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { LISTINGS } from "@/data/listings";
import { classifyCatalogCheck, classifyDiscovery, type PolicyVerdict, policyReport, runTier, wouldPublish } from "@/lib/automation/publish-policy";

function argValue(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

const kind = argValue("--kind");
if (kind !== "discovery" && kind !== "catalog") {
  console.error("Usage: publish-policy.mts --kind discovery|catalog [--base REV] [--summary FILE] [--now ISO] [--report FILE] [--json FILE]");
  process.exit(2);
}
const base = argValue("--base") ?? "HEAD";
const now = argValue("--now") ? new Date(argValue("--now")!) : new Date();
if (Number.isNaN(now.getTime())) {
  console.error("--now isn't a valid date");
  process.exit(2);
}

/** A file at the base revision, or null when it didn't exist there. */
function atBase(path: string): unknown {
  try {
    return JSON.parse(execFileSync("git", ["show", `${base}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    return null;
  }
}
const current = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const summaryPath = argValue("--summary");
const summary = summaryPath ? (JSON.parse(readFileSync(summaryPath, "utf8")) as Record<string, unknown>) : null;
const count = (key: string) => (summary && typeof summary[key] === "number" ? (summary[key] as number) : null);

let verdict: PolicyVerdict;
if (kind === "discovery") {
  verdict = classifyDiscovery({
    before: (atBase("src/data/collected.json") ?? { listings: [] }) as never,
    after: current("src/data/collected.json") as never,
    stateBefore: atBase("src/data/discovery-state.json") as never,
    stateAfter: current("src/data/discovery-state.json") as never,
    now,
    sourcesNeedingAttention: count("sourcesNeedingAttention"),
  });
} else {
  verdict = classifyCatalogCheck({
    before: (atBase("src/data/source-status.json") ?? { listings: {} }) as never,
    after: current("src/data/source-status.json") as never,
    catalog: LISTINGS,
    failedChecks: count("warnings"),
  });
}

const report = policyReport(verdict);
console.log(report);
const reportPath = argValue("--report");
if (reportPath) writeFileSync(reportPath, report);
const jsonPath = argValue("--json");
if (jsonPath) {
  writeFileSync(
    jsonPath,
    JSON.stringify({ kind, tier: runTier(verdict), routine: wouldPublish(verdict, "routine"), validated: wouldPublish(verdict, "validated"), ...verdict }, null, 2),
  );
}
