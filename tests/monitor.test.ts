import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { type GitHubApi, GitHubError } from "@/lib/automation/github-sync";
import { alertBody, assessWorkflow, MONITORED, type Problem, syncAlertIssue, type WorkflowRun } from "@/lib/automation/monitor";

// The automation monitor: which run histories are problems, and how the single
// alert issue is kept in sync. GitHub is mocked.

const NOW = new Date("2026-11-25T12:00:00Z");
const DAILY = MONITORED.find((r) => r.file === "catalog-check.yml")!;
const WEEKLY = MONITORED.find((r) => r.file === "discovery.yml")!;
const CI = MONITORED.find((r) => r.file === "ci.yml")!;
const run = (hoursAgo: number, conclusion: string | null, event = "schedule", extra: Partial<WorkflowRun> = {}): WorkflowRun => ({
  event,
  status: conclusion === null ? "in_progress" : "completed",
  conclusion,
  created_at: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
  html_url: `https://github.com/o/r/actions/runs/${hoursAgo}`,
  head_branch: "main",
  ...extra,
});

describe("automation health", () => {
  test("a recent success is healthy, even if it arrived hours late", () => {
    assert.deepEqual(assessWorkflow(DAILY, [run(13, "success")], NOW), []);
    assert.deepEqual(assessWorkflow(WEEKLY, [run(6 * 24, "success")], NOW), []);
  });

  test("the latest finished run failing is a problem; a run still going is ignored", () => {
    const [p] = assessWorkflow(DAILY, [run(1, null), run(3, "failure"), run(27, "success")], NOW);
    assert.equal(p.key, "catalog-check.yml:failed");
    assert.match(p.message, /Daily catalog check: the latest run .* ended "failure"/);
    assert.equal(p.url, "https://github.com/o/r/actions/runs/3");
    for (const c of ["timed_out", "startup_failure", "cancelled"]) assert.equal(assessWorkflow(DAILY, [run(2, c), run(26, "success")], NOW).length, 1, c);
  });

  test("a schedule that stopped is noticed: no success within the limit", () => {
    const [p] = assessWorkflow(DAILY, [run(50, "success")], NOW);
    assert.equal(p.key, "catalog-check.yml:stale");
    assert.match(p.message, /hasn't succeeded for 50 hours .* expected within 40/);
    assert.equal(assessWorkflow(WEEKLY, [run(10 * 24, "success")], NOW)[0].key, "discovery.yml:stale");
    // Failing every day for two days is both failed and stale.
    assert.deepEqual(assessWorkflow(DAILY, [run(2, "failure"), run(26, "failure"), run(50, "success")], NOW).map((x) => x.key), ["catalog-check.yml:failed", "catalog-check.yml:stale"]);
  });

  test("a manual run counts; pull-request CI and other branches don't", () => {
    assert.deepEqual(assessWorkflow(DAILY, [run(2, "success", "workflow_dispatch")], NOW), []);
    // CI only watches pushes to main: a failing PR run isn't an alert.
    assert.deepEqual(assessWorkflow(CI, [run(1, "failure", "pull_request"), run(2, "success", "push")], NOW), []);
    assert.equal(assessWorkflow(CI, [run(1, "failure", "push"), run(2, "success", "push")], NOW)[0].key, "ci.yml:failed");
    assert.deepEqual(assessWorkflow(DAILY, [run(1, "failure", "schedule", { head_branch: "automation/catalog-status" }), run(3, "success")], NOW), []);
    // CI has no age limit: a quiet week without pushes is fine.
    assert.deepEqual(assessWorkflow(CI, [run(24 * 30, "success", "push")], NOW), []);
  });

  test("no runs at all is reported", () => {
    assert.equal(assessWorkflow(DAILY, [], NOW)[0].key, "catalog-check.yml:none");
  });
});

type Call = { method: string; path: string; body?: unknown };
function mockApi(openIssues: { number: number; body?: string }[]) {
  const calls: Call[] = [];
  const api: GitHubApi = {
    async request<T>(method: string, path: string, body?: unknown): Promise<T> {
      calls.push({ method, path, body });
      if (method === "POST" && path.endsWith("/labels")) throw new GitHubError(422, "already_exists");
      if (method === "GET") return openIssues as T;
      if (method === "POST" && path.endsWith("/issues")) return { number: 31 } as T;
      return null as T;
    },
  };
  return { api, calls };
}
const PROBLEM: Problem = { workflow: "Daily catalog check", key: "catalog-check.yml:failed", message: "Daily catalog check failed.", url: "https://run/1" };
const STALE: Problem = { workflow: "Weekly discovery", key: "discovery.yml:stale", message: "Weekly discovery is stale.", url: null };

describe("the alert issue", () => {
  test("opens when something is wrong", async () => {
    const { api, calls } = mockApi([]);
    assert.equal(await syncAlertIssue(api, "o/r", [PROBLEM], "https://monitor"), "Opened alert #31.");
    const created = calls.at(-1)!.body as { title: string; body: string; labels: string[] };
    assert.equal(created.title, "Automation needs attention");
    assert.deepEqual(created.labels, ["automation-alert"]);
    assert.match(created.body, /Daily catalog check failed\. \(\[run\]\(https:\/\/run\/1\)\)/);
  });

  test("the same problems again change nothing (no notification noise)", async () => {
    const { api, calls } = mockApi([{ number: 31, body: alertBody([PROBLEM], "https://old") }]);
    assert.equal(await syncAlertIssue(api, "o/r", [PROBLEM], "https://monitor"), "Alert #31 already lists these problems.");
    assert.ok(!calls.some((c) => c.method === "PATCH" || c.path.endsWith("/comments")));
  });

  test("new or different problems update the issue and comment, so watchers hear about it", async () => {
    const { api, calls } = mockApi([{ number: 31, body: alertBody([PROBLEM], "https://old") }]);
    assert.equal(await syncAlertIssue(api, "o/r", [PROBLEM, STALE], "https://monitor"), "Updated alert #31.");
    assert.ok(calls.some((c) => c.method === "PATCH" && c.path === "/repos/o/r/issues/31"));
    assert.match((calls.at(-1)!.body as { body: string }).body, /The problems changed:[\s\S]*Weekly discovery is stale/);
  });

  test("closes with a comment when everything is healthy; quiet when it already was", async () => {
    const { api, calls } = mockApi([{ number: 31, body: "x" }]);
    assert.equal(await syncAlertIssue(api, "o/r", [], "https://monitor"), "Automation recovered; closed alert #31.");
    assert.deepEqual(calls.at(-1), { method: "PATCH", path: "/repos/o/r/issues/31", body: { state: "closed" } });
    const quiet = mockApi([]);
    assert.equal(await syncAlertIssue(quiet.api, "o/r", [], "https://monitor"), "Automation is healthy; no alert is open.");
  });
});

describe("the monitor's wiring", () => {
  const workflow = readFileSync(".github/workflows/monitor.yml", "utf8");

  test("it watches every monitored workflow by its real name, so a rename can't silently stop alerts", () => {
    for (const rule of MONITORED) {
      const file = readFileSync(`.github/workflows/${rule.file}`, "utf8");
      const name = /^name:\s*(.+)$/m.exec(file)![1].trim();
      assert.ok(workflow.includes(`"${name}"`), `${rule.file} ("${name}") isn't in monitor.yml's workflow_run list`);
    }
  });

  test("it runs on its own schedule too, with exactly the permissions it needs", () => {
    assert.match(workflow, /schedule:\s*\n\s*#[^\n]*\n\s*- cron:/);
    assert.match(workflow, /^permissions: \{\}$/m);
    // The job's whole permission block: reading code (checkout of a private repo
    // fails without it, as the first run did on 2026-11-25), reading runs, and the issue.
    const block = /^ {4}permissions:\n((?: {6}.+\n)+)/m.exec(workflow)?.[1] ?? "";
    const granted = block.trim().split("\n").map((l) => l.trim().replace(/\s*#.*$/, "")).sort();
    assert.deepEqual(granted, ["actions: read", "contents: read", "issues: write"]);
  });
});
