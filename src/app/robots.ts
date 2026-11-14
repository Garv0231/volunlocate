import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site-url";

// Everything public may be crawled. Pages that shouldn't be indexed say so
// themselves with a noindex tag (the Saved page, and every not-found page), which
// only works if crawlers are allowed to fetch them. The sitemap is listed only
// once the site URL is configured.
export default function robots(): MetadataRoute.Robots {
  const origin = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
