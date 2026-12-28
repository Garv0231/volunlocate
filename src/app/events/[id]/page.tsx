import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EventDetail } from "@/components/event-detail";
import { ListingStatic } from "@/components/listing-static";
import { absoluteUrl, reportHref } from "@/config/site-url";
import { getAllEventIds, getEventById, getEvents } from "@/lib/events";
import { pageMetadata } from "@/lib/metadata";
import { buildTime, canonicalListing, eventJsonLd, isIndexable, listingDescription, listingTitle, serializeJsonLd } from "@/lib/seo";

// The whole page comes from the catalog, so it must stay fully static. This also
// makes the first request for an ID that isn't in the catalog wait for the page to
// render (and call notFound) instead of streaming into a prerendered shell.
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return getAllEventIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  const event = getEventById(id);
  // Unknown IDs get the not-found page, which Next.js marks noindex.
  if (!event) return { title: "Opportunity not found" };
  return pageMetadata({
    title: listingTitle(event),
    description: listingDescription(event),
    // Links with ?zip=… (kept so "back" restores a search) are the same page.
    path: `/events/${id}`,
    canonicalPath: `/events/${canonicalListing(event, getEvents(), buildTime()).id}`,
    image: event.image ? { url: event.image.url, alt: event.image.alt } : null,
    // A listing the site no longer shows (ended, or not re-verified) stays reachable
    // from old links but leaves search results. Pages are built with each deploy.
    index: isIndexable(event, buildTime()),
  });
}

// Every listing's page is prerendered (generateStaticParams), so the only IDs
// rendered on request are ones that aren't in the catalog. `params` is awaited
// before any <Suspense> boundary so those get a real HTTP 404: once a response
// starts streaming, its status can't change.
export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const { id } = await params;
  const event = getEventById(id);
  if (!event) notFound();
  // Structured data only when the listing's own fields can describe it accurately.
  const jsonLd = eventJsonLd(event, absoluteUrl(`/events/${id}`));
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />}
      {/* The prerendered HTML is this fallback: the listing's own content, so search
          engines and visitors get it at once. The browser then swaps in the full page. */}
      <Suspense fallback={<ListingStatic event={event} />}>
        <EventDetail id={id} />
      </Suspense>
      <ReportProblem title={event.title} url={absoluteUrl(`/events/${id}`)} />
    </div>
  );
}

/**
 * "Report a problem" for this listing: a prefilled email to REPORT_EMAIL. Shown only
 * when that's set where the site is built, so no address is published by default.
 */
function ReportProblem({ title, url }: { title: string; url: string }) {
  const href = reportHref({ title, url });
  if (!href) return null;
  return (
    <p className="mt-6 text-sm text-subtle">
      Something wrong or out of date?{" "}
      <a href={href} className="font-medium text-brand-strong underline-offset-4 hover:underline">
        Report a problem with this listing
      </a>
    </p>
  );
}
