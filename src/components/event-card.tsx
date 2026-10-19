import { CalendarDays, MapPin } from "lucide-react";
import Link from "next/link";
import { AgeLabel } from "@/components/age-label";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { categoryLabel } from "@/lib/categories";
import { formatDistance } from "@/lib/geo";
import { formatDate, formatMonthDay, formatTimeRange } from "@/lib/time";
import type { VolunteerEvent } from "@/lib/types";

export function EventCard({
  event,
  distance,
  href,
}: {
  event: VolunteerEvent;
  distance: number | null;
  href: string;
}) {
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  const { month, day } = formatMonthDay(start, event.timeZone);

  return (
    <article
      className={`group relative flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-brand/30 ${
        event.isCancelled ? "opacity-75" : ""
      }`}
    >
      <div className="relative aspect-[16/10]">
        <EventCover event={event} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" />
        <div className="absolute top-3 left-3 flex flex-col items-center rounded-xl bg-white/95 px-2.5 py-1.5 leading-none text-neutral-900 shadow-sm">
          <span className="text-[10px] font-semibold tracking-wider uppercase">{month}</span>
          <span className="mt-0.5 text-lg font-semibold">{day}</span>
        </div>
        <div className="absolute top-3 right-3 z-10">
          <FavoriteButton eventId={event.id} title={event.title} />
        </div>
        <div className="absolute bottom-3 left-3 flex gap-1.5">
          {event.collectionMethod === "sample" && (
            <span className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
              Sample
            </span>
          )}
          {event.isCancelled && (
            <span className="rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white">
              Cancelled
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-semibold tracking-wide text-brand uppercase">
          {categoryLabel(event.category)}
        </p>
        <h3 className="mt-1.5 text-[17px] leading-snug font-semibold text-ink">
          <Link href={href} className="after:absolute after:inset-0 after:content-['']">
            {event.title}
          </Link>
        </h3>
        <p className="mt-1 text-sm text-muted">{event.organizer}</p>

        <dl className="mt-4 space-y-1.5 text-sm text-ink">
          <div className="flex items-center gap-2">
            <dt className="sr-only">Date and time</dt>
            <CalendarDays aria-hidden className="size-4 shrink-0 text-muted" />
            <dd>
              {formatDate(start, event.timeZone)}
              <span className="text-muted"> · {formatTimeRange(start, end, event.timeZone)}</span>
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="sr-only">Location</dt>
            <MapPin aria-hidden className="size-4 shrink-0 text-muted" />
            <dd>
              {distance !== null ? (
                <>
                  <span className="font-medium">{formatDistance(distance)}</span>
                  <span className="text-muted"> · {event.city}</span>
                </>
              ) : (
                event.city
              )}
            </dd>
          </div>
        </dl>

        <div className="mt-auto pt-4">
          <AgeLabel event={event} />
        </div>
      </div>
    </article>
  );
}
