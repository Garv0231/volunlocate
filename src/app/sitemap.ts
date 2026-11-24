import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { siteUrl } from "@/config/site-url";
import { getEvents } from "@/lib/events";
import { buildTime, sitemapEntries } from "@/lib/seo";

// Generated from the catalog when the site is built: the home page plus every
// listing still shown at build time, each dated by when its details were last
// confirmed. Every merge to main redeploys the site, so listings added, updated or
// removed by discovery and the daily check show up here with the next deploy.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  // The output only depends on the build (catalog and build time), so it isn't recomputed between deploys.
  cacheLife("max");
  return sitemapEntries(getEvents(), siteUrl(), buildTime());
}
