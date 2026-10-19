import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DetailSkeleton, EventDetail } from "@/components/event-detail";
import { site } from "@/config/site";
import { getAllEventIds, getEventInfo } from "@/lib/events";

export function generateStaticParams() {
  return getAllEventIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  const info = getEventInfo(id);
  if (!info) return { title: "Opportunity not found" };
  const title = site.samplePreview ? `${info.title} (Sample)` : info.title;
  const description = site.samplePreview
    ? `Sample listing with a fictional organizer. ${info.summary}`
    : info.summary;
  return {
    title,
    description,
    openGraph: { title, description, siteName: site.name, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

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
