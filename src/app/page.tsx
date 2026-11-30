import type { Metadata } from "next";
import { Suspense } from "react";
import { Explorer } from "@/components/explorer";
import { RiseText } from "@/components/rise-text";
import { ExplorerSkeleton } from "@/components/skeletons";
import { site } from "@/config/site";
import { siteUrl } from "@/config/site-url";
import { pageMetadata } from "@/lib/metadata";
import { serializeJsonLd, websiteJsonLd } from "@/lib/seo";

// Filtered views (?zip=…&cat=…) are the same page as far as search engines go, so
// they share one canonical URL. The title is the layout's default (site.searchTitle).
export const metadata: Metadata = pageMetadata({ description: site.searchDescription, path: "/" });

export default function Home() {
  return (
    <div className="relative isolate">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(websiteJsonLd(siteUrl())) }} />
      {/* One faint blue glow behind the introduction; nothing else is decorative. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(55%_100%_at_12%_0%,color-mix(in_srgb,var(--brand)_12%,transparent),transparent_72%)]"
      />
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* On wide screens the subtitle sits beside the headline, so results start sooner. */}
        <section className="pt-8 pb-6 sm:pt-12 md:pb-8 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-12">
          <div>
            <p className="label-mono rise text-brand-strong">{site.region}</p>
            <h1 className="mt-3 max-w-3xl text-[2rem] leading-[1.08] font-bold tracking-[-0.03em] text-balance text-ink sm:text-5xl lg:text-[3.5rem]">
              <RiseText text="Find ways to give back, close to home." />
            </h1>
          </div>
          <p
            className="rise mt-3 max-w-xl text-base text-pretty text-muted sm:mt-4 sm:text-lg lg:mt-0 lg:pb-1.5"
            style={{ "--i": 5 } as React.CSSProperties}
          >
            Browse upcoming volunteer opportunities for students, sorted by date and distance from
            your ZIP code.
          </p>
        </section>
        <Suspense fallback={<ExplorerSkeleton />}>
          <Explorer />
        </Suspense>
      </div>
    </div>
  );
}
