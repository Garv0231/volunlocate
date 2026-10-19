"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Clock,
  ExternalLink,
  MapPin,
  Repeat,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { AgeLabel } from "@/components/age-label";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { useNow } from "@/hooks/use-now";
import { categoryLabel } from "@/lib/categories";
import { getEventById } from "@/lib/events";
import { eventDistance, filtersToQuery, parseFilters } from "@/lib/filters";
import { formatDistance } from "@/lib/geo";
import { isCurrent } from "@/lib/opportunities";
import { formatLongDate, formatLongDateRange, formatTimeRange } from "@/lib/time";
import { lookupZip } from "@/lib/zip";

export function EventDetail({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const now = useNow();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const event = now ? getEventById(id, now) : null;
  const origin = filters.zip ? lookupZip(filters.zip) : null;
  const query = filtersToQuery(filters);

  if (!now) return <DetailSkeleton />;
  if (!event) {
    return <p className="py-20 text-center text-muted">This opportunity is no longer available.</p>;
  }

  const distance = eventDistance(event, origin);
  const current = isCurrent(event, now);
  const isSample = event.collectionMethod === "sample";
  // A stale ongoing listing may still be valid, so its signup link stays.
  const showSignup = !event.isCancelled && (current || event.kind === "ongoing");
  const dates =
    event.kind === "event"
      ? { start: new Date(event.startsAt), end: event.endsAt ? new Date(event.endsAt) : null }
      : null;

  return (
    <article className="pt-8">
      <Link
        href={query ? `/?${query}` : "/"}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All opportunities
      </Link>

      <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-3xl sm:aspect-[21/8]">
        <EventCover event={event} sizes="(min-width: 1152px) 1104px, 100vw" priority />
        {isSample && (
          <span className="absolute bottom-4 left-4 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            {event.kind === "event" ? "Sample event" : "Sample opportunity"}
          </span>
        )}
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div>
          <p className="text-sm font-semibold tracking-wide text-brand uppercase">
            {categoryLabel(event.category)}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
            {event.title}
          </h1>
          <p className="mt-2 text-lg text-muted">Hosted by {event.organizer}</p>

          {event.isCancelled && (
            <Notice>
              {event.kind === "event"
                ? "This event has been cancelled by the organizer. Check their site for future dates."
                : "The organizer has paused or ended this opportunity. Check their site for updates."}
            </Notice>
          )}
          {!current &&
            (event.kind === "event" ? (
              <Notice>This event has already happened.</Notice>
            ) : (
              <Notice>
                These details haven&apos;t been confirmed in a while and may be out of date. Check with the
                organizer before signing up.
              </Notice>
            ))}

          <p className="mt-8 text-lg text-pretty text-ink">{event.summary}</p>
          <p className="mt-4 leading-relaxed text-pretty text-muted">{event.description}</p>

          {event.tags.length > 0 && (
            <ul className="mt-8 flex flex-wrap gap-2" aria-label="Tags">
              {event.tags.map((tag) => (
                <li key={tag} className="rounded-full border border-line px-3 py-1 text-sm text-muted">
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-6 shadow-card">
            <dl className="space-y-5 text-sm">
              {event.kind === "ongoing" ? (
                <DetailRow icon={Repeat} label="Schedule">
                  {event.schedule}
                  <span className="block text-muted">Ongoing · choose shifts with the organizer</span>
                </DetailRow>
              ) : (
                dates && (
                  <>
                    <DetailRow icon={CalendarDays} label="Date">
                      {formatLongDateRange(dates.start, dates.end, event.timeZone)}
                    </DetailRow>
                    <DetailRow icon={Clock} label="Time">
                      {formatTimeRange(dates.start, dates.end, event.timeZone)}
                      <span className="block text-muted">Eastern Time</span>
                    </DetailRow>
                  </>
                )
              )}
              <DetailRow icon={MapPin} label="Location">
                {event.venueName && <span className="block">{event.venueName}</span>}
                <span className="block text-muted">
                  {event.address ? `${event.address}, ` : ""}
                  {event.city}, GA {event.zip}
                </span>
                {distance !== null && (
                  <span className="mt-1 block font-medium" title="Straight-line distance from the center of your ZIP code">
                    {distance < 1 ? "" : "About "}
                    {formatDistance(distance)} from {filters.zip}
                  </span>
                )}
              </DetailRow>
              <DetailRow icon={UserRound} label="Age requirement">
                <AgeLabel event={event} />
                {event.ageNote && <span className="mt-2 block text-muted">{event.ageNote}</span>}
              </DetailRow>
            </dl>

            <div className="mt-6 space-y-2">
              {showSignup && (
                <a
                  href={event.signupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                >
                  {isSample ? "Placeholder signup (sample)" : "Sign up with organizer"}
                  <ExternalLink aria-hidden className="size-4" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
              <FavoriteButton eventId={event.id} title={event.title} variant="full" />
            </div>

            <p className="mt-4 text-xs leading-relaxed text-muted">
              {isSample
                ? "This is a sample listing for previewing the site. Its signup link goes to a placeholder page."
                : "Signup happens on the organizer's site. Confirm details and age requirements there."}
            </p>
            {event.lastVerifiedAt && (
              <p className="mt-2 text-xs text-muted">
                Details last confirmed {formatLongDate(new Date(event.lastVerifiedAt), event.timeZone)}.
              </p>
            )}
          </div>
        </aside>
      </div>
    </article>
  );
}

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
      <div>
        <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
        <dd className="mt-1 text-ink">{children}</dd>
      </div>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="mt-6 flex items-start gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn"
    >
      <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}

export function DetailSkeleton() {
  return (
    <div className="pt-8" aria-hidden>
      <div className="h-4 w-36 animate-pulse rounded-full bg-surface-muted" />
      <div className="mt-6 aspect-[16/9] animate-pulse rounded-3xl bg-surface-muted sm:aspect-[21/8]" />
      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div className="h-4 w-24 animate-pulse rounded-full bg-surface-muted" />
          <div className="h-9 w-3/4 animate-pulse rounded-full bg-surface-muted" />
          <div className="h-5 w-1/2 animate-pulse rounded-full bg-surface-muted" />
        </div>
        <div className="h-80 animate-pulse rounded-2xl bg-surface-muted" />
      </div>
    </div>
  );
}
