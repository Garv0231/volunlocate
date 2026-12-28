import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Explorer } from "@/components/explorer";
import { ExplorerStatic } from "@/components/explorer-static";
import { NextUp, NextUpSkeleton } from "@/components/next-up";
import { RiseText } from "@/components/rise-text";
import { site } from "@/config/site";
import { siteUrl } from "@/config/site-url";
import { pageMetadata } from "@/lib/metadata";
import { buildTime, serializeJsonLd, websiteJsonLd } from "@/lib/seo";

// Filtered views (?zip=…&cat=…) are the same page as far as search engines go, so
// they share one canonical URL. The title is the layout's default (site.searchTitle).
export const metadata: Metadata = pageMetadata({ description: site.searchDescription, path: "/" });

// Marks the prerendered results when the link carries a search, before they're painted
// (see ExplorerStatic).
const MARK_SEARCH_SCRIPT = 'if(location.search.length>1)document.currentScript.parentElement.dataset.search=""';

export default function Home() {
  return (
    <div className="relative isolate">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd(siteUrl())) }} />
      {/* The brand texture: faint contour lines behind the introduction, fading into
          the page, with a low blue light from the top left. Decorative only. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] overflow-hidden">
        <div className="contours absolute inset-0 text-brand/[0.16] [mask-position:30%_35%]" />
        <div className="absolute inset-0 bg-[radial-gradient(60%_90%_at_10%_0%,color-mix(in_srgb,var(--brand)_10%,transparent),transparent_70%)]" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-linear-to-b from-transparent to-bg" />
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* On wide screens "Next up" sits beside the headline, so the page proves itself at once. */}
        <section className="grid gap-6 pt-8 pb-5 sm:pt-14 md:pb-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-end lg:gap-14">
          <div>
            <p className="rise inline-flex items-center gap-2 text-sm font-medium text-muted">
              <MapPin aria-hidden className="size-4 text-brand-strong" />
              {site.region}
            </p>
            <h1 className="font-display mt-3 max-w-3xl text-[2.5rem] leading-[0.98] text-balance text-ink sm:text-6xl lg:text-[4.25rem]">
              <RiseText text="Find ways to give back, close to home." />
            </h1>
            <p
              className="rise mt-4 max-w-xl text-base text-pretty text-muted sm:mt-5 sm:text-lg"
              style={{ "--i": 5 } as React.CSSProperties}
            >
              Upcoming volunteer opportunities for students, in date order, with distances from your ZIP code.
            </p>
          </div>
          <div className="rise hidden lg:block" style={{ "--i": 6 } as React.CSSProperties}>
            <Suspense fallback={<NextUpSkeleton />}>
              <NextUp />
            </Suspense>
          </div>
        </section>
        {/* The prerendered HTML is this fallback: real listings and links, so search engines
            and visitors get them at once. The browser then swaps in the live results. */}
        <Suspense
          fallback={
            <div className="group/results">
              <script dangerouslySetInnerHTML={{ __html: MARK_SEARCH_SCRIPT }} />
              <ExplorerStatic builtAt={buildTime()} />
            </div>
          }
        >
          <Explorer />
        </Suspense>
      </div>
    </div>
  );
}
