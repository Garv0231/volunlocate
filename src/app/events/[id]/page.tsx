import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DetailSkeleton, EventDetail } from "@/components/event-detail";
import { site } from "@/config/site";
import { getAllEventIds, getEventInfo } from "@/lib/events";
import { canonical } from "@/lib/metadata";

// The whole page comes from the catalog, so it must stay fully static. This also
// makes the first request for an ID that isn't in the catalog wait for the page to
// render (and call notFound) instead of streaming into a prerendered shell.
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return getAllEventIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  const info = getEventInfo(id);
  if (!info) return { title: "Opportunity not found" };
  const title = `${info.title} · ${info.organizer}`;
  const description = info.summary;
  return {
    title,
    description,
    openGraph: { title, description, siteName: site.name, type: "website" },
    twitter: { card: "summary", title, description },
    // Links with ?zip=… (kept so "back" restores a search) are the same page.
    ...canonical(`/events/${id}`),
  };
}

// Every listing's page is prerendered (generateStaticParams), so the only IDs
// rendered on request are ones that aren't in the catalog. `params` is awaited
// before any <Suspense> boundary so those get a real HTTP 404: once a response
// starts streaming, its status can't change.
export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const { id } = await params;
  if (!getEventInfo(id)) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Suspense fallback={<DetailSkeleton />}>
        <EventDetail id={id} />
      </Suspense>
    </div>
  );
}
