import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DetailSkeleton, EventDetail } from "@/components/event-detail";
import { getAllEventIds, getEventTitle } from "@/lib/events";

export function generateStaticParams() {
  return getAllEventIds().map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/events/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: getEventTitle(id) ?? "Opportunity not found" };
}

export default async function EventPage({ params }: PageProps<"/events/[id]">) {
  const { id } = await params;
  if (!getEventTitle(id)) notFound();

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Suspense fallback={<DetailSkeleton />}>
        <EventDetail id={id} />
      </Suspense>
    </div>
  );
}
