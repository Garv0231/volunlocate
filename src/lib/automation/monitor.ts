import { type GitHubApi, GitHubError } from "@/lib/automation/github-sync";

// Watches the site's automation (the daily catalog check, weekly discovery, the
// weekly link check and CI on main) and keeps ONE alert issue open while anything is wrong: a run that
// failed, or a schedule that stopped producing successful runs. GitHub notifies
// the repository's watchers when the issue opens, when its problems change (a
// comment), and when it closes. Health rules are pure functions, tested below the
// API layer.

export interface WorkflowRun {
  event: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  html_url: string;
  head_branch: string | null;
}

export interface MonitorRule {
  /** The workflow file, e.g. "catalog-check.yml". */
  file: string;
  /** How it's named in the alert. */
  name: string;
  /** Alert if no run has succeeded for this long; null to skip the age check. */
  maxAgeHours: number | null;
  /** Only these trigger events count (e.g. CI pushes to main, not pull requests). */
  events: string[];
}

// Scheduled runs have arrived 7–13 hours after their cron time, so the age limits
// leave room for one late run before alerting.
export const MONITORED: MonitorRule[] = [
  { file: "catalog-check.yml", name: "Daily catalog check", maxAgeHours: 40, events: ["schedule", "workflow_dispatch"] },
  { file: "discovery.yml", name: "Weekly discovery", maxAgeHours: 9 * 24, events: ["schedule", "workflow_dispatch"] },
  { file: "link-check.yml", name: "Weekly link check", maxAgeHours: 9 * 24, events: ["schedule", "workflow_dispatch"] },
  { file: "ci.yml", name: "CI on main", maxAgeHours: null, events: ["push"] },
];

const FAILED = new Set(["failure", "timed_out", "startup_failure", "cancelled"]);

export interface Problem {
  workflow: string;
  /** Stable identity, so the alert only notifies when the set of problems changes. */
  key: string;
  message: string;
  url: string | null;
}

/**
 * What's wrong with one workflow, given its recent runs on main (newest first).
 * Runs still in progress are ignored. The latest finished run failing is a problem;
 * so is no successful run within the age limit (a schedule that stopped, or keeps
 * failing). A workflow with no runs at all is reported too.
 */
export function assessWorkflow(rule: MonitorRule, runs: WorkflowRun[], now: Date): Problem[] {
  const relevant = runs.filter((r) => rule.events.includes(r.event) && (r.head_branch ?? "main") === "main");
  const finished = relevant.filter((r) => r.status === "completed");
  const problems: Problem[] = [];
  const latest = finished[0];
  if (!latest) {
    return [{ workflow: rule.name, key: `${rule.file}:none`, message: `${rule.name} has no finished runs on main.`, url: null }];
  }
  if (latest.conclusion && FAILED.has(latest.conclusion)) {
    problems.push({
      workflow: rule.name,
      key: `${rule.file}:failed`,
      message: `${rule.name}: the latest run (${latest.created_at.slice(0, 16).replace("T", " ")} UTC, ${latest.event}) ended "${latest.conclusion}".`,
      url: latest.html_url,
    });
  }
  if (rule.maxAgeHours !== null) {
    const lastSuccess = finished.find((r) => r.conclusion === "success");
    const ageHours = lastSuccess ? (now.getTime() - Date.parse(lastSuccess.created_at)) / 3_600_000 : Infinity;
    if (ageHours > rule.maxAgeHours) {
      problems.push({
        workflow: rule.name,
        key: `${rule.file}:stale`,
        message: lastSuccess
          ? `${rule.name} hasn't succeeded for ${Math.round(ageHours)} hours (last success ${lastSuccess.created_at.slice(0, 16).replace("T", " ")} UTC; expected within ${rule.maxAgeHours}). Its schedule may have stopped, or every run since is failing.`
          : `${rule.name} has no successful run among its recent runs.`,
        url: lastSuccess?.html_url ?? latest.html_url,
      });
    }
  }
  return problems;
}

const FINGERPRINT = /<!-- automation-alert: ([^>]*) -->/;

/** The alert issue's body, ending in a hidden fingerprint of the problem set. */
export function alertBody(problems: Problem[], runUrl: string): string {
  const keys = problems.map((p) => p.key).sort().join(",");
  return [
    `Something in the site's automation needs attention ([monitor run](${runUrl})). This issue updates itself and closes when everything is healthy again.`,
    "",
    ...problems.map((p) => `- ${p.message}${p.url ? ` ([run](${p.url}))` : ""}`),
    "",
    "Until it's fixed, listings may not be re-checked or discovered on schedule. Nothing is published or removed by a failed run: data only changes through a successful run's pull request.",
    "",
    `<!-- automation-alert: ${keys} -->`,
  ].join("\n");
}

export const ALERT_LABEL = "automation-alert";
export const ALERT_TITLE = "Automation needs attention";

/**
 * Opens the alert issue when problems appear, updates it (with a comment, so
 * watchers are notified) when the set of problems changes, and closes it with a
 * comment when everything is healthy. A run that finds the same problems as last
 * time changes nothing, so there's no notification noise.
 */
export async function syncAlertIssue(api: GitHubApi, repo: string, problems: Problem[], runUrl: string): Promise<string> {
  try {
    await api.request("POST", `/repos/${repo}/labels`, { name: ALERT_LABEL, color: "D73A4A", description: "Site automation failed or stopped running" });
  } catch (error) {
    if (!(error instanceof GitHubError && error.status === 422)) throw error; // 422: it exists
  }
  const open = await api.request<{ number: number; body?: string | null; pull_request?: unknown }[]>(
    "GET",
    `/repos/${repo}/issues?state=open&labels=${ALERT_LABEL}`,
  );
  const issue = open.find((i) => !i.pull_request);
  if (problems.length === 0) {
    if (!issue) return "Automation is healthy; no alert is open.";
    await api.request("POST", `/repos/${repo}/issues/${issue.number}/comments`, { body: `Recovered: every monitored workflow is healthy again ([monitor run](${runUrl})).` });
    await api.request("PATCH", `/repos/${repo}/issues/${issue.number}`, { state: "closed" });
    return `Automation recovered; closed alert #${issue.number}.`;
  }
  const body = alertBody(problems, runUrl);
  if (!issue) {
    const created = await api.request<{ number: number }>("POST", `/repos/${repo}/issues`, { title: ALERT_TITLE, body, labels: [ALERT_LABEL] });
    return `Opened alert #${created.number}.`;
  }
  const before = FINGERPRINT.exec(issue.body ?? "")?.[1] ?? "";
  const after = FINGERPRINT.exec(body)![1];
  if (before === after) return `Alert #${issue.number} already lists these problems.`;
  await api.request("PATCH", `/repos/${repo}/issues/${issue.number}`, { body });
  await api.request("POST", `/repos/${repo}/issues/${issue.number}/comments`, {
    body: `The problems changed:\n\n${problems.map((p) => `- ${p.message}`).join("\n")}`,
  });
  return `Updated alert #${issue.number}.`;
}
