import { BadgeCheck, CalendarDays, MapPin, Repeat, Users } from "lucide-react";
import Link from "next/link";
import { AgeLabel } from "@/components/age-label";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { serviceHoursNote } from "@/data/service-hours";
import { supervisionLabel } from "@/lib/age";
import { availabilityView } from "@/lib/availability";
import { categoryLabel } from "@/lib/categories";
import { eventWhen, locationSummary } from "@/lib/display";
import { formatMonthDay } from "@/lib/time";
import type { DatedOpportunity, Opportunity } from "@/lib/types";

// One card, two layouts: compact on phones (a small thumbnail beside the
// title, so several results fit on screen) and a vertical card with a large
// cover from `sm` up.
export function EventCard({
  event,
  distance,
  href,
  now,
}: {
  event: Opportunity;
  distance: number | null;
  href: string;
  now: Date;
}) {
  const guardian = supervisionLabel(event);
  const availability = availabilityView(event, now);

  return (
    <article
      // Phones: a grid with the thumbnail beside the title and the details
      // full-width below. From `sm` up: a vertical card with a large cover.
      // The title link covers the card, so the whole card shows its focus ring.
      className="lift group relative grid w-full grid-cols-[5rem_minmax(0,1fr)] gap-x-3.5 overflow-hidden rounded-card border border-line bg-surface p-3 shadow-card has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:outline-offset-2 has-[h3_a:focus-visible]:outline-focus sm:flex sm:flex-col sm:gap-0 sm:p-0"
    >
      <div
        className={`relative size-20 self-start overflow-hidden rounded-xl bg-surface-muted sm:aspect-[16/9] sm:size-auto sm:w-full sm:rounded-none ${
          event.isCancelled ? "grayscale" : ""
        } [&_img]:transition-transform [&_img]:duration-500 [&_img]:ease-(--ease-out-strong) motion-safe:group-hover:[&_img]:scale-[1.03]`}
      >
        <EventCover event={event} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 80px" />
        {/* Darkens the top of photos so the badges stay legible. */}
        <div aria-hidden className="absolute inset-x-0 top-0 hidden h-20 bg-linear-to-b from-bg/50 to-transparent sm:block" />
        <div className="absolute top-3 left-3 hidden sm:block">
          {event.kind === "event" ? <DateBadge event={event} /> : <OngoingBadge />}
        </div>
        {event.isCancelled && (
          <span className="absolute bottom-1.5 left-1.5 rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger sm:bottom-3 sm:left-3 sm:px-2.5 sm:py-1">
            Cancelled
          </span>
        )}
      </div>

      {/* Above the title link's overlay, so it stays clickable. */}
      <div className="absolute top-2 right-2 z-10 sm:top-3 sm:right-3">
        <FavoriteButton eventId={event.id} title={event.title} />
      </div>

      <div className="min-w-0 pr-10 sm:px-5 sm:pt-5">
        <p className="label-mono text-subtle">
          {categoryLabel(event.category)}
          {event.kind === "ongoing" && <span className="sm:hidden"> · Ongoing</span>}
        </p>
        <h3 className="mt-1 text-base leading-snug font-semibold tracking-tight text-balance text-ink transition-colors group-hover:text-white sm:mt-1.5 sm:text-lg">
          <Link
            href={href}
            className="after:absolute after:inset-0 after:z-[1] after:content-[''] focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </h3>
        <p className="mt-0.5 truncate text-sm text-muted">{event.organizer}</p>
      </div>

      <div className="col-span-2 mt-3 flex min-w-0 flex-1 flex-col sm:mt-0 sm:px-5 sm:pb-5">
        <dl className="space-y-1 text-sm text-ink sm:mt-4 sm:space-y-1.5">
          {event.kind === "event" ? (
            <div className="flex items-start gap-2">
              <dt className="sr-only">Date and time</dt>
              <CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
              <dd>
                <EventWhen event={event} />
              </dd>
            </div>
          ) : (
            <div className="flex items-start gap-2">
              <dt className="sr-only">Schedule</dt>
              <Repeat aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
              <dd>{event.schedule}</dd>
            </div>
          )}
          <div className="flex items-start gap-2">
            <dt className="sr-only">Location</dt>
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
            <dd>{locationSummary(event, distance)}</dd>
          </div>
        </dl>

        <div className="mt-auto pt-3 sm:pt-5">
          <div className="flex flex-wrap gap-1.5">
            {!event.isCancelled && <AvailabilityBadge view={availability} />}
            <AgeLabel event={event} />
            {serviceHoursNote(event) && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-strong">
                <BadgeCheck aria-hidden className="size-3.5" />
                Service hours
              </span>
            )}
          </div>
          {guardian && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-subtle">
              <Users aria-hidden className="size-3.5 shrink-0" />
              {guardian}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

const TILE = "rounded-xl border border-line-strong bg-bg/85 text-ink shadow-card";

function DateBadge({ event }: { event: DatedOpportunity }) {
  const { month, day } = formatMonthDay(new Date(event.startsAt), event.timeZone);
  return (
    <div className={`${TILE} flex min-w-12 flex-col items-center px-2.5 py-1.5 leading-none`}>
      <span className="label-mono text-[10px] leading-none text-muted">{month}</span>
      <span className="mt-1 text-lg leading-none font-bold tabular-nums">{day}</span>
    </div>
  );
}

function OngoingBadge() {
  return (
    <span className={`${TILE} flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold`}>
      <Repeat aria-hidden className="size-3.5 text-muted" />
      Ongoing
    </span>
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
