import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site-url";
import { getEvents } from "@/lib/events";
import { buildTime, sitemapEntries } from "@/lib/seo";

// Generated when the site is built. Empty until SITE_URL is set (see README
// "Deploying"), because a sitemap needs absolute URLs and we don't guess a domain.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Built once with the site rather than on every request.
  "use cache";
  return sitemapEntries(getEvents(), siteUrl(), buildTime());
}
