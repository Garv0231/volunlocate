// Backtest of the publishing policy: replays it over every bot commit merged into
// main, and prints what it would have published automatically at each level. The
// output is the evidence for (or against) enabling a level. Changes nothing.
//
//   node --import ./tests/register.mjs scripts/backtest-policy.mts [--rev REV] [PR:SHA ...]
//
// REV (default origin/main) supplies the bot commits that were merged. Each PR:SHA
// adds a bot run that a later run replaced before merging (the bot branch is
// force-pushed); their SHAs are in each pull request's timeline
// ("head_ref_force_pushed" events) and can be fetched with `git fetch origin SHA`.
//
// History has no run summaries, so the run-level checks are reconstructed:
// discovery counts the sources discovery-state.json recorded as not "ok" after the
// commit; for the catalog check, failed pages aren't recorded anywhere, so none are
// assumed. Listings are classified against today's catalog. Each commit's time is
// used as "now".

import { execFileSync } from "node:child_process";
import { LISTINGS } from "@/data/listings";
import { classifyCatalogCheck, classifyDiscovery, type PolicyVerdict, runTier, TIERS, wouldPublish } from "@/lib/automation/publish-policy";
import type { DiscoveryState } from "@/lib/discovery/types";

const args = process.argv.slice(2);
const revAt = args.indexOf("--rev");
const rev = revAt >= 0 ? args[revAt + 1] : "origin/main";
const extra = args.filter((a, i) => /^\d+:[0-9a-f]{7,40}$/.test(a) && args[i - 1] !== "--rev").map((a) => a.split(":"));
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const at = (sha: string, path: string): unknown => {
  try {
    return JSON.parse(git("show", `${sha}:${path}`));
  } catch {
    return null;
  }
};

// Which pull request merged each bot commit.
const prOf = new Map<string, string>();
for (const line of git("log", "--merges", "--format=%H %P%x09%s", rev).split("\n").filter(Boolean)) {
  const [shas, subject] = line.split("\t");
  const parents = shas.split(" ").slice(1);
  const pr = /#(\d+)/.exec(subject)?.[1];
  if (pr && parents[1]) {
    // Every commit only on the merged side belongs to that pull request.
    for (const sha of git("rev-list", `${parents[0]}..${parents[1]}`).split("\n").filter(Boolean)) prOf.set(sha, pr);
  }
}

const DATA = ["src/data/collected.json", "src/data/discovery-state.json", "src/data/source-status.json"];
const merged = git("log", "--reverse", "--author=github-actions\\[bot\\]", "--format=%H%x09%aI", rev, "--", ...DATA)
  .split("\n")
  .filter(Boolean)
  .map((l) => l.split("\t"));
for (const [pr, sha] of extra) prOf.set(git("rev-parse", sha).trim(), `${pr} (superseded run)`);
const commits = [...merged, ...extra.map(([, sha]) => [git("rev-parse", sha).trim(), git("log", "-1", "--format=%aI", sha).trim()])].sort((a, b) =>
  a[1].localeCompare(b[1]),
);

const totals = { routine: 0, validated: 0 };
for (const [sha, date] of commits) {
  const files = git("diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n").filter(Boolean);
  const now = new Date(date);
  let verdict: PolicyVerdict;
  let kind: string;
  if (files.includes("src/data/source-status.json")) {
    kind = "catalog check";
    verdict = classifyCatalogCheck({
      before: (at(`${sha}^`, "src/data/source-status.json") ?? { listings: {} }) as never,
      after: at(sha, "src/data/source-status.json") as never,
      catalog: LISTINGS,
      failedChecks: 0,
    });
  } else {
    kind = "discovery";
    const stateAfter = at(sha, "src/data/discovery-state.json") as DiscoveryState | null;
    verdict = classifyDiscovery({
      before: (at(`${sha}^`, "src/data/collected.json") ?? { listings: [] }) as never,
      after: at(sha, "src/data/collected.json") as never,
      stateBefore: at(`${sha}^`, "src/data/discovery-state.json") as never,
      stateAfter: stateAfter as never,
      now,
      sourcesNeedingAttention: stateAfter ? Object.values(stateAfter.sources).filter((s) => s.status !== "ok").length : 0,
    });
  }
  const routine = wouldPublish(verdict, "routine");
  const validated = wouldPublish(verdict, "validated");
  if (routine) totals.routine++;
  if (validated) totals.validated++;
  const counts = TIERS.map((t) => `${verdict.changes.filter((c) => c.tier === t).length} ${t}`).join(", ");
  console.log(`\n#${prOf.get(sha) ?? "?"} ${kind} ${sha.slice(0, 9)} (${date.slice(0, 10)}): ${counts}; run tier ${runTier(verdict)}; auto at routine: ${routine ? "YES" : "no"}; at validated: ${validated ? "YES" : "no"}`);
  for (const b of verdict.blockers) console.log(`  blocker: ${b}`);
  for (const c of verdict.changes) console.log(`  ${c.tier.padEnd(8)} ${c.id}: ${c.what} (${c.why})`);
}
console.log(
  `\n${commits.length} bot runs (${merged.length} merged, ${extra.length} superseded). Would have published automatically: ${totals.routine} at the routine level, ${totals.validated} at the validated level.`,
);
