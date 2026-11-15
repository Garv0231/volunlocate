// Used by the catalog-check and discovery workflows to keep each one's bot pull
// request and review issue in sync with its latest run (GitHub REST API).
//
//   sync-github.mts pr --changed true|false [--title "..."] [--body-file pr-body.md]
//   sync-github.mts issue --summary summary.json [--label name] [--title "..."] [--body-file issue-body.md]
//
// The pull request is found by its branch (BRANCH) and the issue by its label, so
// each workflow manages only its own. Without --title/--label, the catalog check's
// names are used.
//
// Needs GITHUB_TOKEN, GITHUB_REPOSITORY and RUN_URL in the environment. The token is
// never printed.

import { readFileSync } from "node:fs";
import { restApi, reviewItemCount, syncPullRequest, syncReviewIssue } from "@/lib/automation/github-sync";

function arg(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? (process.argv[i + 1] ?? null) : null;
}

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const MAX_BODY = 60_000; // GitHub's limit is 65,536 characters.
const bodyFile = arg("--body-file");
const body = bodyFile ? readFileSync(bodyFile, "utf8").slice(0, MAX_BODY) : undefined;
const api = restApi(env("GITHUB_TOKEN"));
const repo = env("GITHUB_REPOSITORY");
const runUrl = env("RUN_URL");

const command = process.argv[2];
if (command === "pr") {
  const changed = arg("--changed");
  if (changed !== "true" && changed !== "false") throw new Error("--changed must be true or false");
  console.log(
    await syncPullRequest(api, {
      repo,
      branch: env("BRANCH"),
      base: "main",
      title: arg("--title") ?? "Catalog check: re-confirmed listings",
      changed: changed === "true",
      body,
      runUrl,
    }),
  );
} else if (command === "issue") {
  const summaryFile = arg("--summary");
  if (!summaryFile) throw new Error("--summary is required");
  const summary = JSON.parse(readFileSync(summaryFile, "utf8")) as { actions: number; due?: number };
  console.log(
    await syncReviewIssue(api, {
      repo,
      label: arg("--label") ?? "catalog-review",
      title: arg("--title") ?? "Catalog needs review",
      actions: reviewItemCount(summary),
      body,
      runUrl,
    }),
  );
} else {
  throw new Error(`unknown command "${command}" (expected "pr" or "issue")`);
}
