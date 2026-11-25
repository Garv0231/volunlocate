// Checks the site's automation and keeps the alert issue in sync (see
// src/lib/automation/monitor.ts). Run by .github/workflows/monitor.yml after each
// automation run and once a day. Needs GITHUB_TOKEN (actions: read, issues: write),
// GITHUB_REPOSITORY and RUN_URL. The token is never printed.

import { restApi } from "@/lib/automation/github-sync";
import { assessWorkflow, MONITORED, syncAlertIssue, type WorkflowRun } from "@/lib/automation/monitor";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const api = restApi(env("GITHUB_TOKEN"));
const repo = env("GITHUB_REPOSITORY");
const now = new Date();
const problems = [];
for (const rule of MONITORED) {
  const { workflow_runs } = await api.request<{ workflow_runs: WorkflowRun[] }>(
    "GET",
    `/repos/${repo}/actions/workflows/${rule.file}/runs?branch=main&per_page=30`,
  );
  const found = assessWorkflow(rule, workflow_runs, now);
  console.log(`${rule.name}: ${found.length ? found.map((p) => p.message).join(" | ") : "healthy"}`);
  problems.push(...found);
}
console.log(await syncAlertIssue(api, repo, problems, env("RUN_URL")));
