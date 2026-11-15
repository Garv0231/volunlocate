import { ALLOW_ALL, DISALLOW_ALL, isPathAllowed, parseRobots, type RobotsRules } from "@/lib/source-check/robots";

// A deliberately polite HTTP client for checking official pages:
// - obeys robots.txt (an unreachable robots.txt means "don't crawl")
// - one request at a time per site, honoring Crawl-delay
// - timeouts, a size limit, and at most one retry for transient failures
// - re-checks robots.txt for every redirect hop
// - reports anti-bot challenges as "blocked" and never tries to get past them
// A failure is reported as a failure; callers must never read it as "open" or "closed".

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type FetchFailureKind =
  | "robots-disallowed"
  | "blocked"
  | "http-error"
  | "rate-limited"
  | "network"
  | "timeout"
  | "redirect-error"
  | "malformed";

export type FetchOutcome =
  | { ok: true; url: string; finalUrl: string; status: number; redirects: string[]; text: string }
  | { ok: false; url: string; kind: FetchFailureKind; status: number | null; message: string; redirects: string[] };

/** How a site's robots.txt was obtained. Exceptions can only apply to a specific failure. */
export type RobotsSource = "file" | "missing" | "unreachable" | "invalid-redirect";

/**
 * A documented, path-limited exception for one site whose robots.txt can't be read
 * because of a specific technical fault (see src/data/source-checks.ts). It applies
 * only while robots.txt fails in exactly that way: if the site publishes a readable
 * robots.txt, that file is obeyed instead.
 */
export interface RobotsException {
  origin: string;
  appliesWhen: Extract<RobotsSource, "invalid-redirect">;
  /** Exact paths that may be fetched; everything else on the site stays disallowed. */
  allowPaths: string[];
}

export interface FetcherOptions {
  fetch?: FetchLike;
  /** Full User-Agent header; its first token is matched against robots.txt groups. */
  userAgent: string;
  timeoutMs?: number;
  maxBytes?: number;
  /** Minimum gap between requests to the same site. */
  minDelayMs?: number;
  /** Crawl-delays longer than this make the site unchecked rather than slowing the run. */
  maxCrawlDelaySeconds?: number;
  sleep?: (ms: number) => Promise<void>;
  clock?: () => number;
  robotsExceptions?: RobotsException[];
}

const MAX_REDIRECTS = 5;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const TEXT_TYPES = /^(text\/html|application\/xhtml\+xml|text\/plain)/i;
// Interstitials served instead of the real page. Matching one means we were blocked.
// Only markers of the interstitial itself: ordinary pages often load Cloudflare's
// "challenge-platform" script or a reCAPTCHA contact form without blocking anyone.
const CHALLENGE = [
  /verifying that you are not a robot/i,
  /checking (if the site connection is secure|your browser)/i,
  /<title>\s*(just a moment\.\.\.|one moment, please\.\.\.|attention required! \| cloudflare|access denied|bot verification)\s*<\/title>/i,
  /please wait while your request is being verified/i,
  /window\._cf_chl_opt\b/,
  /geo\.captcha-delivery\.com\/captcha/i,
];

export function looksLikeChallenge(html: string): boolean {
  return CHALLENGE.some((re) => re.test(html));
}

// No TypeScript parameter properties here: Node runs these files with type stripping.
class FailedFetch extends Error {
  readonly kind: FetchFailureKind;
  readonly status: number | null;
  constructor(kind: FetchFailureKind, status: number | null, message: string) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

export class PoliteFetcher {
  private readonly fetchImpl: FetchLike;
  private readonly robots = new Map<string, Promise<{ rules: RobotsRules; source: RobotsSource }>>();
  private readonly lastRequestAt = new Map<string, number>();
  private readonly options: Required<Omit<FetcherOptions, "fetch">>;

  constructor(options: FetcherOptions) {
    this.fetchImpl = options.fetch ?? ((url, init) => fetch(url, init));
    this.options = {
      userAgent: options.userAgent,
      timeoutMs: options.timeoutMs ?? 20_000,
      maxBytes: options.maxBytes ?? 3_000_000,
      minDelayMs: options.minDelayMs ?? 2_000,
      maxCrawlDelaySeconds: options.maxCrawlDelaySeconds ?? 120,
      sleep: options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
      clock: options.clock ?? Date.now,
      robotsExceptions: options.robotsExceptions ?? [],
    };
  }

  private get agentToken(): string {
    return this.options.userAgent.split(/[\s/]/)[0];
  }

  /** The robots.txt rules for a site, fetched once per run, with any documented exception applied. */
  async rulesFor(origin: string): Promise<RobotsRules> {
    let loaded = this.robots.get(origin);
    if (!loaded) {
      loaded = this.loadRobots(origin);
      this.robots.set(origin, loaded);
    }
    const { rules, source } = await loaded;
    const exception = this.options.robotsExceptions.find((e) => e.origin === origin && e.appliesWhen === source);
    if (!exception) return rules;
    return {
      rules: [
        { allow: false, pattern: "/" },
        ...exception.allowPaths.map((path) => ({ allow: true, pattern: `${path}$` })),
      ],
      crawlDelay: null,
    };
  }

  private async loadRobots(origin: string): Promise<{ rules: RobotsRules; source: RobotsSource }> {
    const unreachable = { rules: DISALLOW_ALL, source: "unreachable" as const };
    let url = `${origin}/robots.txt`;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let res: Response;
      try {
        res = await this.request(url, false);
      } catch {
        return unreachable;
      }
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel();
        const next = resolveLocation(url, res.headers.get("location"));
        if (!next) return { rules: DISALLOW_ALL, source: "invalid-redirect" };
        url = next;
        continue;
      }
      if (res.status >= 400 && res.status < 500) {
        await res.body?.cancel();
        return { rules: ALLOW_ALL, source: "missing" };
      }
      if (!res.ok) {
        await res.body?.cancel();
        return unreachable;
      }
      try {
        return { rules: parseRobots(await readText(res, 500_000), this.agentToken), source: "file" };
      } catch {
        return unreachable;
      }
    }
    // RFC 9309: more than five redirects may be treated as unavailable.
    return { rules: ALLOW_ALL, source: "missing" };
  }

  private async waitTurn(origin: string, crawlDelay: number | null): Promise<void> {
    const gap = Math.max(this.options.minDelayMs, (crawlDelay ?? 0) * 1000);
    const last = this.lastRequestAt.get(origin);
    const wait = last === undefined ? 0 : last + gap - this.options.clock();
    if (wait > 0) await this.options.sleep(wait);
    this.lastRequestAt.set(origin, this.options.clock());
  }

  private async request(url: string, politely: boolean, crawlDelay: number | null = null): Promise<Response> {
    const origin = new URL(url).origin;
    if (politely) await this.waitTurn(origin, crawlDelay);
    try {
      return await this.fetchImpl(url, {
        redirect: "manual",
        headers: { "User-Agent": this.options.userAgent, Accept: "text/html,text/plain;q=0.9" },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (error) {
      const name = (error as Error).name;
      throw new FailedFetch(
        name === "TimeoutError" || name === "AbortError" ? "timeout" : "network",
        null,
        name === "TimeoutError" || name === "AbortError" ? `no response within ${this.options.timeoutMs / 1000}s` : "network error",
      );
    }
  }

  /**
   * GET a page if robots.txt allows it, following redirects. Never throws.
   * With `expect: "image"` (the link checker), the response must be an image and
   * its body isn't read; `text` is then empty.
   */
  async get(url: string, { expect = "page" }: { expect?: "page" | "image" } = {}): Promise<FetchOutcome> {
    const redirects: string[] = [];
    const fail = (kind: FetchFailureKind, status: number | null, message: string): FetchOutcome => ({
      ok: false,
      url,
      kind,
      status,
      message,
      redirects,
    });
    let current = url;
    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const target = new URL(current);
        if (target.protocol !== "https:") return fail("redirect-error", null, `refused non-https URL ${current}`);
        const rules = await this.rulesFor(target.origin);
        if (!isPathAllowed(rules, target.pathname + target.search)) {
          return fail("robots-disallowed", null, `robots.txt disallows ${target.host}${target.pathname}`);
        }
        if (rules.crawlDelay !== null && rules.crawlDelay > this.options.maxCrawlDelaySeconds) {
          return fail("robots-disallowed", null, `crawl-delay of ${rules.crawlDelay}s is longer than allowed`);
        }
        const res = await this.requestWithRetry(current, rules.crawlDelay);
        if (res.status >= 300 && res.status < 400) {
          await res.body?.cancel();
          const next = resolveLocation(current, res.headers.get("location"));
          if (!next) return fail("redirect-error", res.status, "redirect without a valid location");
          redirects.push(next);
          current = next;
          continue;
        }
        if (res.status === 429) {
          await res.body?.cancel();
          return fail("rate-limited", 429, "rate limited (HTTP 429)");
        }
        if (res.status === 401 || res.status === 403) {
          await res.body?.cancel();
          return fail("blocked", res.status, `access refused (HTTP ${res.status})`);
        }
        if (!res.ok) {
          await res.body?.cancel();
          return fail("http-error", res.status, `HTTP ${res.status}`);
        }
        const type = res.headers.get("content-type") ?? "";
        if (expect === "image") {
          if (!/^image\//i.test(type)) {
            // A site's anti-bot page served in place of the photo means we were blocked,
            // not that the photo is gone.
            if (TEXT_TYPES.test(type) && looksLikeChallenge(await readText(res, this.options.maxBytes).catch(() => ""))) {
              return fail("blocked", res.status, "anti-bot challenge page");
            }
            await res.body?.cancel().catch(() => {});
            return fail("malformed", res.status, `expected an image, got "${type || "none"}"`);
          }
          await res.body?.cancel();
          return { ok: true, url, finalUrl: current, status: res.status, redirects, text: "" };
        }
        if (!TEXT_TYPES.test(type)) {
          await res.body?.cancel();
          return fail("malformed", res.status, `unexpected content type "${type || "none"}"`);
        }
        const text = await readText(res, this.options.maxBytes);
        if (looksLikeChallenge(text)) return fail("blocked", res.status, "anti-bot challenge page");
        if (!text.trim()) return fail("malformed", res.status, "empty response");
        return { ok: true, url, finalUrl: current, status: res.status, redirects, text };
      }
      return fail("redirect-error", null, `more than ${MAX_REDIRECTS} redirects`);
    } catch (error) {
      if (error instanceof FailedFetch) return fail(error.kind, error.status, error.message);
      return fail("network", null, "unexpected error");
    }
  }

  /** One retry for timeouts, network errors, 429 and 5xx, honoring Retry-After up to a minute. */
  private async requestWithRetry(url: string, crawlDelay: number | null): Promise<Response> {
    let res: Response;
    try {
      res = await this.request(url, true, crawlDelay);
    } catch (error) {
      if (!(error instanceof FailedFetch)) throw error;
      await this.options.sleep(5_000);
      return this.request(url, true, crawlDelay);
    }
    if (!RETRYABLE_STATUS.has(res.status)) return res;
    const retryAfter = Number(res.headers.get("retry-after"));
    await res.body?.cancel();
    await this.options.sleep(Math.min(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 5_000, 60_000));
    return this.request(url, true, crawlDelay);
  }
}

function resolveLocation(base: string, location: string | null): string | null {
  if (!location) return null;
  try {
    const next = new URL(location, base);
    return next.protocol === "https:" || next.protocol === "http:" ? (next.hostname ? next.href : null) : null;
  } catch {
    return null;
  }
}

async function readText(res: Response, maxBytes: number): Promise<string> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel();
    throw new FailedFetch("malformed", res.status, `response larger than ${maxBytes} bytes`);
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > maxBytes) throw new FailedFetch("malformed", res.status, `response larger than ${maxBytes} bytes`);
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}
