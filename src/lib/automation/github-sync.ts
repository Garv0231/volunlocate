// Keeps the automatic catalog check's single bot pull request and single review
// issue in sync with the latest run, using GitHub's REST API directly (the
// workflow's built-in token; no gh CLI edit commands). Tested with a mocked API.

export interface GitHubApi {
  /** Calls the REST API. Resolves with the parsed JSON (null for 204); throws GitHubError otherwise. */
  request<T = unknown>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T>;
}

export class GitHubError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A GitHubApi over fetch. The token is only ever sent in the Authorization header. */
export function restApi(token: string, fetchImpl: typeof fetch = fetch): GitHubApi {
  return {
    async request<T>(method: string, path: string, body?: unknown): Promise<T> {
      const res = await fetchImpl(`https://api.github.com${path}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        const message = (() => {
          try {
            return (JSON.parse(text) as { message?: string }).message ?? "";
          } catch {
            return "";
          }
        })();
        throw new GitHubError(res.status, `${method} ${path} failed: HTTP ${res.status}${message ? ` (${message})` : ""}`);
      }
      return (res.status === 204 ? null : await res.json()) as T;
    },
  };
}

export const BOT_LOGIN = "github-actions[bot]";

interface PullRequest {
  number: number;
  head: { sha: string; ref: string };
}

export interface PullRequestSync {
  repo: string; // "owner/name"
  branch: string;
  base: string;
  title: string;
  /** Whether this run's results differ from the base branch. */
  changed: boolean;
  /** PR description; required when changed. */
  body?: string;
  runUrl: string;
}

/**
 * - changed: update the open bot PR's description, or open one.
 * - unchanged: the base branch already has the latest results, so an open bot PR is
 *   outdated. Comment why, close it, and delete its branch, but only if the branch
 *   still points at the PR's head and that commit was made by the bot.
 * Returns a one-line summary of what was done.
 */
export async function syncPullRequest(api: GitHubApi, opts: PullRequestSync): Promise<string> {
  const owner = opts.repo.split("/")[0];
  const open = await api.request<PullRequest[]>(
    "GET",
    `/repos/${opts.repo}/pulls?state=open&base=${encodeURIComponent(opts.base)}&head=${encodeURIComponent(`${owner}:${opts.branch}`)}`,
  );
  const pr = open[0];

  if (opts.changed) {
    if (!opts.body) throw new Error("a pull request body is required when there are changes");
    if (pr) {
      await api.request("PATCH", `/repos/${opts.repo}/pulls/${pr.number}`, { body: opts.body });
      return `Updated pull request #${pr.number}.`;
    }
    const created = await api.request<{ number: number }>("POST", `/repos/${opts.repo}/pulls`, {
      title: opts.title,
      head: opts.branch,
      base: opts.base,
      body: opts.body,
    });
    return `Opened pull request #${created.number}.`;
  }

  if (!pr) return "No changes and no open bot pull request.";
  await api.request("POST", `/repos/${opts.repo}/issues/${pr.number}/comments`, {
    body:
      `Closing automatically: the latest catalog check ([run](${opts.runUrl})) produced no changes compared with \`${opts.base}\`, ` +
      `so this pull request's results are out of date (for example, a status it proposed has changed back, or the confirmations were already merged). ` +
      `A new pull request will open if a future run finds changes.`,
  });
  await api.request("PATCH", `/repos/${opts.repo}/pulls/${pr.number}`, { state: "closed" });

  // Delete the branch only if nothing else has been pushed to it since.
  const ref = await api.request<{ object: { sha: string } }>(
    "GET",
    `/repos/${opts.repo}/git/ref/heads/${encodeURIComponent(opts.branch)}`,
  );
  if (ref.object.sha !== pr.head.sha) {
    return `Closed outdated pull request #${pr.number}; kept branch ${opts.branch} (it has newer commits).`;
  }
  const commit = await api.request<{ author: { login: string } | null; committer: { login: string } | null }>(
    "GET",
    `/repos/${opts.repo}/commits/${ref.object.sha}`,
  );
  if (commit.author?.login !== BOT_LOGIN || commit.committer?.login !== BOT_LOGIN) {
    return `Closed outdated pull request #${pr.number}; kept branch ${opts.branch} (its latest commit isn't the bot's).`;
  }
  await api.request("DELETE", `/repos/${opts.repo}/git/refs/heads/${encodeURIComponent(opts.branch)}`);
  return `Closed outdated pull request #${pr.number} and deleted branch ${opts.branch}.`;
}

/** Items that keep the review issue open: things to review plus hand checks coming due. */
export function reviewItemCount(summary: { actions: number; due?: number }): number {
  return summary.actions + (summary.due ?? 0);
}

export interface IssueSync {
  repo: string;
  label: string;
  title: string;
  /** Number of items needing review. */
  actions: number;
  /** Issue description; required when actions > 0. */
  body?: string;
  runUrl: string;
}

/** Opens or updates the single review issue while anything needs review; closes it otherwise. */
export async function syncReviewIssue(api: GitHubApi, opts: IssueSync): Promise<string> {
  try {
    await api.request("POST", `/repos/${opts.repo}/labels`, {
      name: opts.label,
      color: "FBCA04",
      description: "Automatic catalog check needs a person",
    });
  } catch (error) {
    // 422: the label already exists.
    if (!(error instanceof GitHubError && error.status === 422)) throw error;
  }
  const issues = await api.request<{ number: number; pull_request?: unknown }[]>(
    "GET",
    `/repos/${opts.repo}/issues?state=open&labels=${encodeURIComponent(opts.label)}`,
  );
  const issue = issues.find((i) => !i.pull_request);

  if (opts.actions > 0) {
    if (!opts.body) throw new Error("an issue body is required when there are review items");
    if (issue) {
      await api.request("PATCH", `/repos/${opts.repo}/issues/${issue.number}`, { body: opts.body });
      return `Updated review issue #${issue.number}.`;
    }
    const created = await api.request<{ number: number }>("POST", `/repos/${opts.repo}/issues`, {
      title: opts.title,
      body: opts.body,
      labels: [opts.label],
    });
    return `Opened review issue #${created.number}.`;
  }
  if (!issue) return "Nothing needs review and no review issue is open.";
  await api.request("POST", `/repos/${opts.repo}/issues/${issue.number}/comments`, {
    body: `The latest check (${opts.runUrl}) found nothing that needs review.`,
  });
  await api.request("PATCH", `/repos/${opts.repo}/issues/${issue.number}`, { state: "closed" });
  return `Closed review issue #${issue.number}.`;
}
