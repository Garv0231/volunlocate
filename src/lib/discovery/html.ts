import { decodeEntities } from "@/lib/source-check/text";

// Small HTML helpers for the extractors. Regular expressions only: the pages are
// read for a handful of known patterns, and anything unexpected is reported as
// "page not recognized" rather than guessed at.

export function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/[\s ​﻿]+/g, " ")
    .trim();
}

/** An absolute https URL for a link found on `base`, or null if it isn't one. */
export function resolveUrl(base: string, href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(decodeEntities(href.trim()), base);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** The URL without its query string and fragment, for comparing links to the same page. */
export function withoutQuery(url: string): string {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname.replace(/\/+$/, "") || "/"}`;
  } catch {
    return url;
  }
}

/** Every parsed JSON-LD block on the page; blocks that aren't valid JSON are skipped. */
export function jsonLdBlocks(html: string): unknown[] {
  const blocks: unknown[] = [];
  const re = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    try {
      blocks.push(JSON.parse(m[1]));
    } catch {
      // Malformed block: ignored, and the extractor reports if nothing usable is left.
    }
  }
  return blocks;
}

/** Calls `visit` for every object nested anywhere in `value`. */
export function walkObjects(value: unknown, visit: (node: Record<string, unknown>) => void, depth = 0): void {
  if (depth > 40 || value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walkObjects(item, visit, depth + 1);
    return;
  }
  const node = value as Record<string, unknown>;
  visit(node);
  for (const child of Object.values(node)) walkObjects(child, visit, depth + 1);
}

export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The HTML from the element carrying class `startClass` up to the first of `endMarkers`. */
export function section(html: string, startClass: string, endMarkers: string[]): string | null {
  // The element itself, not a mention of the class in the page's stylesheet.
  const start = html.search(new RegExp(`<[a-z0-9]+\\b[^>]*class=["'][^"']*\\b${startClass}\\b`, "i"));
  if (start < 0) return null;
  const ends = endMarkers.map((m) => html.indexOf(m, start + startClass.length)).filter((i) => i > start);
  return html.slice(start, ends.length ? Math.min(...ends) : start + 30_000);
}
