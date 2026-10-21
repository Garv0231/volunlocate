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
  const title = `${info.title} · ${info.organizer}`;
  const description = info.summary;
  return {
    title,
    description,
    openGraph: { title, description, siteName: site.name, type: "website" },
    twitter: { card: "summary", title, description },
  };
}

// `params` is URL data, so it's read inside <Suspense>: the page container and
// skeleton form the route's shared shell, which makes navigation instant.
export default function EventPage({ params }: PageProps<"/events/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Suspense fallback={<DetailSkeleton />}>
        <EventForParams params={params} />
      </Suspense>
    </div>
  );
}

async function EventForParams({ params }: Pick<PageProps<"/events/[id]">, "params">) {
  const { id } = await params;
  if (!getEventInfo(id)) notFound();
  return <EventDetail id={id} />;
}
