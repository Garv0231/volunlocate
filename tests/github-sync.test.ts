import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  BOT_LOGIN,
  type GitHubApi,
  GitHubError,
  restApi,
  syncPullRequest,
  syncReviewIssue,
} from "@/lib/automation/github-sync";

// GitHub is mocked: these tests never call the real API.

type Call = { method: string; path: string; body?: unknown };

function mockApi(responses: Record<string, unknown | GitHubError>) {
  const calls: Call[] = [];
  const api: GitHubApi = {
    async request<T>(method: string, path: string, body?: unknown): Promise<T> {
      calls.push({ method, path, body });
      const key = `${method} ${path.split("?")[0]}`;
      const response = key in responses ? responses[key] : null;
      if (response instanceof GitHubError) throw response;
      return response as T;
    },
  };
  return { api, calls, did: (method: string, pathPart: string) => calls.some((c) => c.method === method && c.path.includes(pathPart)) };
}

const PR_OPTS = {
  repo: "owner/repo",
  branch: "automation/catalog-status",
  base: "main",
  title: "Catalog check: re-confirmed listings",
  runUrl: "https://github.com/owner/repo/actions/runs/1",
};
const OPEN_PR = [{ number: 7, head: { sha: "abc123", ref: "automation/catalog-status" } }];

describe("bot pull request sync", () => {
  test("changes and no open PR: opens one against main from the bot branch", async () => {
    const { api, calls } = mockApi({ "GET /repos/owner/repo/pulls": [], "POST /repos/owner/repo/pulls": { number: 8 } });
    const result = await syncPullRequest(api, { ...PR_OPTS, changed: true, body: "report" });
    assert.equal(result, "Opened pull request #8.");
    assert.match(calls[0].path, /state=open&base=main&head=owner%3Aautomation%2Fcatalog-status/);
    assert.deepEqual(calls[1].body, { title: PR_OPTS.title, head: PR_OPTS.branch, base: "main", body: "report" });
  });

  test("changes and an open PR: updates its description only", async () => {
    const { api, calls } = mockApi({ "GET /repos/owner/repo/pulls": OPEN_PR });
    assert.equal(await syncPullRequest(api, { ...PR_OPTS, changed: true, body: "new report" }), "Updated pull request #7.");
    assert.deepEqual(calls.slice(1), [{ method: "PATCH", path: "/repos/owner/repo/pulls/7", body: { body: "new report" } }]);
  });

  test("no changes and an open PR: explains, closes it and deletes the bot's branch", async () => {
    const { api, calls } = mockApi({
      "GET /repos/owner/repo/pulls": OPEN_PR,
      "GET /repos/owner/repo/git/ref/heads/automation%2Fcatalog-status": { object: { sha: "abc123" } },
      "GET /repos/owner/repo/commits/abc123": { author: { login: BOT_LOGIN }, committer: { login: BOT_LOGIN } },
    });
    const result = await syncPullRequest(api, { ...PR_OPTS, changed: false });
    assert.equal(result, "Closed outdated pull request #7 and deleted branch automation/catalog-status.");
    const [, comment, close, , , del] = calls;
    assert.equal(comment.path, "/repos/owner/repo/issues/7/comments");
    assert.match((comment.body as { body: string }).body, /no changes compared with `main`.*out of date/);
    assert.deepEqual(close, { method: "PATCH", path: "/repos/owner/repo/pulls/7", body: { state: "closed" } });
    assert.deepEqual(del, { method: "DELETE", path: "/repos/owner/repo/git/refs/heads/automation%2Fcatalog-status", body: undefined });
  });

  test("the branch is kept if it moved after the PR head or its commit isn't the bot's", async () => {
    const moved = mockApi({
      "GET /repos/owner/repo/pulls": OPEN_PR,
      "GET /repos/owner/repo/git/ref/heads/automation%2Fcatalog-status": { object: { sha: "def456" } },
    });
    assert.match(await syncPullRequest(moved.api, { ...PR_OPTS, changed: false }), /kept branch .* newer commits/);
    assert.equal(moved.did("DELETE", "/git/refs/"), false);

    const human = mockApi({
      "GET /repos/owner/repo/pulls": OPEN_PR,
      "GET /repos/owner/repo/git/ref/heads/automation%2Fcatalog-status": { object: { sha: "abc123" } },
      "GET /repos/owner/repo/commits/abc123": { author: { login: "someone" }, committer: { login: BOT_LOGIN } },
    });
    assert.match(await syncPullRequest(human.api, { ...PR_OPTS, changed: false }), /isn't the bot's/);
    assert.equal(human.did("DELETE", "/git/refs/"), false);
    assert.equal(human.did("PATCH", "/pulls/7"), true, "the outdated PR is still closed");
  });

  test("no changes and no open PR: does nothing", async () => {
    const { api, calls } = mockApi({ "GET /repos/owner/repo/pulls": [] });
    assert.equal(await syncPullRequest(api, { ...PR_OPTS, changed: false }), "No changes and no open bot pull request.");
    assert.equal(calls.length, 1);
  });

  test("API errors propagate so the workflow run fails visibly", async () => {
    const { api } = mockApi({ "GET /repos/owner/repo/pulls": new GitHubError(403, "Resource not accessible by integration") });
    await assert.rejects(syncPullRequest(api, { ...PR_OPTS, changed: true, body: "x" }), /Resource not accessible/);
  });
});

describe("review issue sync", () => {
  const ISSUE_OPTS = { repo: "owner/repo", label: "catalog-review", title: "Catalog needs review", runUrl: "https://run" };

  test("items to review: creates the label (or tolerates it existing) and opens the issue", async () => {
    const { api, calls } = mockApi({
      "POST /repos/owner/repo/labels": new GitHubError(422, "already_exists"),
      "GET /repos/owner/repo/issues": [{ number: 3, pull_request: {} }],
      "POST /repos/owner/repo/issues": { number: 9 },
    });
    assert.equal(await syncReviewIssue(api, { ...ISSUE_OPTS, actions: 2, body: "report" }), "Opened review issue #9.");
    assert.deepEqual(calls.at(-1)?.body, { title: "Catalog needs review", body: "report", labels: ["catalog-review"] });
  });

  test("items to review and an open issue: updates it", async () => {
    const { api, calls } = mockApi({ "GET /repos/owner/repo/issues": [{ number: 4 }] });
    assert.equal(await syncReviewIssue(api, { ...ISSUE_OPTS, actions: 1, body: "r" }), "Updated review issue #4.");
    assert.deepEqual(calls.at(-1), { method: "PATCH", path: "/repos/owner/repo/issues/4", body: { body: "r" } });
  });

  test("nothing to review: comments and closes an open issue", async () => {
    const { api, calls } = mockApi({ "GET /repos/owner/repo/issues": [{ number: 4 }] });
    assert.equal(await syncReviewIssue(api, { ...ISSUE_OPTS, actions: 0 }), "Closed review issue #4.");
    assert.deepEqual(calls.at(-1), { method: "PATCH", path: "/repos/owner/repo/issues/4", body: { state: "closed" } });
  });

  test("other label errors still fail", async () => {
    const { api } = mockApi({ "POST /repos/owner/repo/labels": new GitHubError(403, "forbidden") });
    await assert.rejects(syncReviewIssue(api, { ...ISSUE_OPTS, actions: 0 }), /forbidden/);
  });
});

describe("REST client", () => {
  test("sends the token only in the Authorization header and reports HTTP errors without it", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    }) as unknown as typeof fetch;
    const api = restApi("secret-token", fake);
    const error = await api.request("GET", "/repos/o/r/pulls").catch((e: Error) => e);
    assert.ok(error instanceof GitHubError && error.status === 404);
    assert.doesNotMatch(error.message, /secret-token/);
    assert.equal((seen[0].init.headers as Record<string, string>).Authorization, "Bearer secret-token");
    assert.equal(seen[0].url, "https://api.github.com/repos/o/r/pulls");
  });
});
