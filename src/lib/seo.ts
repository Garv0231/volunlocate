import { isCurrent } from "@/lib/opportunities";
import type { Opportunity } from "@/lib/types";

// What search engines are told about the site. Nothing here guesses a domain:
// every function takes the configured origin (see src/config/site-url.ts) and
// produces nothing when there isn't one.

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
}

/** `process.env.BUILD_TIME` as a Date; "now" only as a fallback outside a build (tests, scripts). */
export function buildTime(env: Record<string, string | undefined> = process.env): Date {
  const stamp = env.BUILD_TIME ? new Date(env.BUILD_TIME) : null;
  return stamp && !Number.isNaN(stamp.getTime()) ? stamp : new Date();
}

/**
 * Pages worth indexing: the explorer, the hour tracker, and each listing that's
 * still shown (events that haven't ended, roles that aren't stale) as of `at`.
 * The Saved page is personal and empty for a crawler, so it's left out (and marked
 * noindex). Empty when the site URL isn't configured.
 */
export function sitemapEntries(catalog: readonly Opportunity[], origin: string | null, at: Date): SitemapEntry[] {
  if (!origin) return [];
  const listed = catalog.filter((o) => isCurrent(o, at));
  return [
    { url: `${origin}/` },
    { url: `${origin}/hours` },
    ...listed.map((o) => ({
      url: `${origin}/events/${o.id}`,
      ...(o.lastVerifiedAt ? { lastModified: new Date(o.lastVerifiedAt.length === 10 ? `${o.lastVerifiedAt}T12:00:00Z` : o.lastVerifiedAt) } : {}),
    })),
  ];
}
