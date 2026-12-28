import type { Metadata } from "next";
import { absoluteUrl } from "@/config/site-url";
import { site } from "@/config/site";

// Page metadata in one shape. A page that sets `openGraph` or `twitter` replaces
// the layout's whole object (Next.js merges metadata shallowly), so every page that
// needs its own preview builds all of it here.

interface PageMetadataInput {
  /** The page's own title; the layout adds " | VolunLocate". Omit on the home page. */
  title?: string;
  description: string;
  /** The page's path, e.g. "/events/x". Its canonical URL is on the production site. */
  path: string;
  /** The page search engines should index instead, when this one nearly repeats it. Previews still use `path`. */
  canonicalPath?: string;
  /** An image the page already shows, for link previews, with its alt text. */
  image?: { url: string; alt: string } | null;
  /** False for pages that shouldn't appear in search results. Links on them are still followed. */
  index?: boolean;
}

export function pageMetadata({ title, description, path, canonicalPath, image, index = true }: PageMetadataInput): Metadata {
  const url = absoluteUrl(path);
  // Link previews don't apply the layout's title template, so the full title is spelled out.
  const fullTitle = title ? `${title} | ${site.name}` : site.searchTitle;
  const images = image ? [{ url: image.url, alt: image.alt }] : undefined;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: canonicalPath ? absoluteUrl(canonicalPath) : url },
    openGraph: { type: "website", siteName: site.name, locale: "en_US", url, title: fullTitle, description, ...(images ? { images } : {}) },
    twitter: { card: images ? "summary_large_image" : "summary", title: fullTitle, description, ...(images ? { images } : {}) },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  };
}
