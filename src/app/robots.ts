import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site-url";

// Everything public may be crawled, including the scripts, styles and images pages
// need to render. Pages that shouldn't be in search results (Saved, Volunteer hours,
// not-found pages) say so themselves with a noindex tag, which only works if
// crawlers may fetch them, so nothing is disallowed here. robots.txt isn't a privacy
// control: saved listings and hours never leave the visitor's browser anyway.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
