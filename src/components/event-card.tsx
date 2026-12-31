import { BadgeCheck, CalendarDays, Clock, MapPin, Repeat, Users } from "lucide-react";
import Link from "next/link";
import { AgeLabel } from "@/components/age-label";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { PartnerBadge } from "@/components/partner-badge";
import { serviceHoursNote } from "@/data/service-hours";
import { supervisionLabel } from "@/lib/age";
import { availabilityView } from "@/lib/availability";
import { categoryLabel } from "@/lib/categories";
import { eventWhen, locationSummary } from "@/lib/display";
import { formatMonthDay } from "@/lib/time";
import type { DatedOpportunity, Opportunity } from "@/lib/types";

// One card, two layouts: compact on phones (a small thumbnail beside the title,
// so several results fit on screen) and a vertical card with a large cover from
// `sm` up.
//
// Under a day heading (`underDay`), the day is already on screen, so the cover
// shows the start time and the details give the time range; anywhere else (the
// Saved list, "Nearest first") the card carries its full date.
export function EventCard({
  event,
  distance,
  href,
  now,
  underDay = false,
  headingLevel = 3,
}: {
  event: Opportunity;
  distance: number | null;
  href: string;
  now: Date;
  underDay?: boolean;
  /** 4 under a day heading (h3), so the outline stays in order. */
  headingLevel?: 3 | 4;
}) {
  const guardian = supervisionLabel(event);
  const availability = availabilityView(event, now);
  const Heading = headingLevel === 4 ? "h4" : "h3";

  return (
    <article
      // Phones: a grid with the thumbnail beside the title and the details
      // full-width below. From `sm` up: a vertical card with a large cover.
      // The title link covers the card, so the whole card shows its focus ring.
      className="lift group relative grid w-full grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3.5 overflow-hidden rounded-card bg-surface p-3 shadow-card has-[:is(h3,h4)_a:focus-visible]:outline-2 has-[:is(h3,h4)_a:focus-visible]:outline-offset-2 has-[:is(h3,h4)_a:focus-visible]:outline-focus sm:flex sm:flex-col sm:gap-0 sm:p-0"
    >
      <div
        className={`relative size-22 self-start overflow-hidden rounded-[0.875rem] bg-surface-muted sm:aspect-[3/2] sm:size-auto sm:w-full sm:rounded-none ${
          event.isCancelled ? "grayscale" : ""
        } [&_img]:transition-transform [&_img]:duration-500 [&_img]:ease-(--ease-out-strong) motion-safe:group-hover:[&_img]:scale-[1.035]`}
      >
        <EventCover event={event} sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 88px" morph />
        <div className="absolute top-3 left-3 hidden sm:block">
          {event.kind === "ongoing" ? <OngoingBadge /> : underDay ? <TimeBadge event={event} /> : <DateBadge event={event} />}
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

      <div className="min-w-0 pr-10 sm:px-5 sm:pt-4">
        <p className="label-mono text-subtle">
          {categoryLabel(event.category)}
          {event.kind === "ongoing" && <span className="sm:hidden"> · Ongoing</span>}
        </p>
        <Heading className="mt-1 text-base leading-snug font-semibold tracking-[-0.015em] text-balance text-ink sm:mt-1.5 sm:text-lg">
          <Link
            href={href}
            className="after:absolute after:inset-0 after:z-[1] after:content-[''] focus-visible:outline-none"
          >
            {event.title}
          </Link>
        </Heading>
        <p className="mt-0.5 truncate text-sm text-muted">{event.organizer}</p>
      </div>

      <div className="col-span-2 mt-3 flex min-w-0 flex-1 flex-col sm:mt-0 sm:px-5 sm:pb-5">
        <dl className="space-y-1 text-sm text-ink sm:mt-3 sm:mb-4">
          {event.kind === "event" ? (
            <div className="flex items-start gap-2">
              <dt className="sr-only">{underDay ? "Time" : "Date and time"}</dt>
              {underDay ? (
                <Clock aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
              ) : (
                <CalendarDays aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
              )}
              <dd>
                <EventWhen event={event} underDay={underDay} />
              </dd>
            </div>
          ) : (
            <div className="flex items-start gap-2">
              <dt className="sr-only">Schedule</dt>
              <Repeat aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
              <dd className="line-clamp-2">{event.schedule}</dd>
            </div>
          )}
          <div className="flex items-start gap-2">
            <dt className="sr-only">Location</dt>
            <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
            <dd>{locationSummary(event, distance)}</dd>
          </div>
        </dl>

        {/* Facts as quiet text in two steady lines: openings (and service hours), then
            ages. Only confirmed openings and service hours get a chip. */}
        <div className="mt-3 space-y-1.5 border-t border-line pt-3 sm:mt-auto sm:pt-3.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {!event.isCancelled && <AvailabilityBadge view={availability} quiet />}
            {serviceHoursNote(event) && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-strong">
                <BadgeCheck aria-hidden className="size-3.5" />
                Service hours
              </span>
            )}
            <PartnerBadge organizer={event.organizer} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <AgeLabel event={event} plain />
            {guardian && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <Users aria-hidden className="size-3.5 shrink-0 text-subtle" />
                {guardian}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

// Frosted tiles over the cover photo, top left.
const TILE = "rounded-xl bg-bg/70 text-ink backdrop-blur-md";

function DateBadge({ event }: { event: DatedOpportunity }) {
  const { month, day } = formatMonthDay(new Date(event.startsAt), event.timeZone);
  return (
    <div className={`${TILE} flex min-w-12 flex-col items-center px-2.5 py-1.5 leading-none`}>
      <span className="label-mono text-[10px] leading-none text-muted">{month}</span>
      <span className="font-display mt-1 text-lg leading-none tabular-nums">{day}</span>
    </div>
  );
}

/** Under a day heading: the start time, or nothing when it isn't announced yet. */
function TimeBadge({ event }: { event: DatedOpportunity }) {
  const { time, multiDay } = eventWhen(event);
  if (!time || multiDay) return null;
  const start = time.split(" – ")[0];
  // "9:00 – 11:30 AM" starts at "9:00": add the period from the end.
  const label = /[AP]M$/.test(start) ? start : `${start} ${time.slice(-2)}`;
  return <span className={`${TILE} block rounded-full px-2.5 py-1.5 font-mono text-xs leading-none font-medium`}>{label}</span>;
}

function OngoingBadge() {
  return (
    <span className={`${TILE} flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs leading-none font-semibold`}>
      <Repeat aria-hidden className="size-3.5 text-muted" />
      Ongoing
    </span>
  );
}

// Multi-day events show their date range; the detail page has the times. Under a
// day heading, single-day events show just the time.
function EventWhen({ event, underDay }: { event: DatedOpportunity; underDay: boolean }) {
  const { date, time, multiDay } = eventWhen(event);
  if (multiDay) return <>{date}</>;
  if (underDay) return <>{time ?? "Time not announced yet"}</>;
  return (
    <>
      {date}
      <span className="text-muted"> · {time ?? "Time not announced yet"}</span>
    </>
  );
}
