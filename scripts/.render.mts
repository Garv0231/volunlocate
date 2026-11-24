import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { isPathAllowed, parseRobots, type RobotsRules } from "@/lib/source-check/robots";
const UA = "VolunLocateBot/1.0 (student volunteer finder; looks for new volunteer events once a week)";
const cache = new Map<string, Promise<RobotsRules | null>>();
function rulesFor(origin: string) {
  if (!cache.has(origin)) cache.set(origin, (async () => {
    try {
      const r = await fetch(`${origin}/robots.txt`, { headers: { "User-Agent": UA } });
      if (r.status >= 400 && r.status < 500) return parseRobots("", "VolunLocateBot"); // no robots file: allowed (RFC 9309)
      if (!r.ok) return null; // server error: treat as disallowed
      const body = await r.text();
      return parseRobots(/<html/i.test(body.slice(0, 300)) ? "" : body, "VolunLocateBot");
    } catch { return null; }
  })());
  return cache.get(origin)!;
}
const [name, url, out] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ userAgent: UA, viewport: { width: 1280, height: 1600 } });
const blocked: string[] = []; const allowed = new Set<string>();
await page.route("**/*", async (route) => {
  const u = new URL(route.request().url());
  if (!/^https?:$/.test(u.protocol)) return route.continue();
  const rules = await rulesFor(u.origin);
  if (!rules || !isPathAllowed(rules, u.pathname + u.search)) { blocked.push(`${u.host}${u.pathname}`); return route.abort(); }
  allowed.add(u.host); return route.continue();
});
const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch((e) => { console.log("goto error:", e.message); return null; });
await page.waitForTimeout(4000);
const text = await page.evaluate(() => document.body?.innerText ?? "");
writeFileSync(`${out}/${name}.render.txt`, text);
await page.screenshot({ path: `${out}/${name}.render.png`, fullPage: true });
console.log(`${name}: HTTP ${resp?.status()} | text ${text.length} chars | hosts used: ${[...allowed].join(", ")}`);
console.log(`  blocked by robots (${blocked.length}): ${[...new Set(blocked)].slice(0, 12).join(" ; ")}`);
await browser.close();
