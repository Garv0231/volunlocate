import { CalendarDays, Info, MapPin, Repeat, Users } from "lucide-react";
import Link from "next/link";
import { AgeLabel } from "@/components/age-label";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { guardianLabel } from "@/lib/age";
import { categoryLabel } from "@/lib/categories";
import { eventWhen, locationSummary } from "@/lib/display";
import { formatMonthDay } from "@/lib/time";
import type { DatedOpportunity, Opportunity } from "@/lib/types";

export function EventCard({
  event,
  distance,
  href,
}: {
  event: Opportunity;
  distance: number | null;
  href: string;
}) {
  const guardian = guardianLabel(event.guardianRequiredUnder);

  return (
    <article
      className={`group relative flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-brand/30 ${
        event.isCancelled ? "opacity-75" : ""
      }`}
    >
      <div className="relative aspect-[16/10] bg-surface-muted">
        <EventCover event={event} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw" />
        <div className="absolute top-3 left-3">
          {event.kind === "event" ? (
            <DateBadge event={event} />
          ) : (
            <span className="flex items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-2 text-xs font-semibold text-neutral-900 shadow-sm">
              <Repeat aria-hidden className="size-3.5" />
              Ongoing
            </span>
          )}
        </div>
        <div className="absolute top-3 right-3 z-10">
          <FavoriteButton eventId={event.id} title={event.title} />
        </div>
        {event.isCancelled && (
          <span className="absolute bottom-3 left-3 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white">
            Cancelled
          </span>
        )}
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
          {event.kind === "event" ? (
            <div className="flex items-start gap-2">
              <dt className="sr-only">Date and time</dt>
              <CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              <dd>
                <EventWhen event={event} />
              </dd>
            </div>
          ) : (
            <div className="flex items-start gap-2">
              <dt className="sr-only">Schedule</dt>
              <Repeat aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              <dd>{event.schedule}</dd>
            </div>
          )}
          <div className="flex items-start gap-2">
            <dt className="sr-only">Location</dt>
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            <dd>{locationSummary(event, distance)}</dd>
          </div>
          {event.availabilityNote && (
            <div className="flex items-start gap-2 text-muted">
              <dt className="sr-only">Availability</dt>
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              <dd className="line-clamp-2">{event.availabilityNote}</dd>
            </div>
          )}
        </dl>

        <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
          <AgeLabel event={event} />
          {guardian && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted">
              <Users aria-hidden className="size-3.5" />
              {guardian}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

function DateBadge({ event }: { event: DatedOpportunity }) {
  const { month, day } = formatMonthDay(new Date(event.startsAt), event.timeZone);
  return (
    <div className="flex flex-col items-center rounded-xl bg-white/95 px-2.5 py-1.5 leading-none text-neutral-900 shadow-sm">
      <span className="text-[10px] font-semibold tracking-wider uppercase">{month}</span>
      <span className="mt-0.5 text-lg font-semibold">{day}</span>
    </div>
  );
}

// Multi-day events show their date range; the detail page has the times.
function EventWhen({ event }: { event: DatedOpportunity }) {
  const { date, time, multiDay } = eventWhen(event);
  if (multiDay) return <>{date}</>;
  return (
    <>
      {date}
      <span className="text-muted"> · {time ?? "Time not announced yet"}</span>
    </>
  );
}
