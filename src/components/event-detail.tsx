"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CircleDot,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  Repeat,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { AgeLabel } from "@/components/age-label";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { site } from "@/config/site";
import { useNow } from "@/hooks/use-now";
import { supervisionLabel } from "@/lib/age";
import { availabilityNotice, availabilityView, checkedDate, signupAction } from "@/lib/availability";
import { categoryLabel } from "@/lib/categories";
import { locationPrecisionNote } from "@/lib/display";
import { getEventById } from "@/lib/events";
import { eventDistance, filtersToQuery, parseFilters } from "@/lib/filters";
import { formatDistance } from "@/lib/geo";
import { isCurrent } from "@/lib/opportunities";
import { formatLongDate, formatLongDateRange, formatTimeRange } from "@/lib/time";
import type { Opportunity } from "@/lib/types";
import { lookupZip } from "@/lib/zip";

export function EventDetail({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const now = useNow();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const event = getEventById(id);
  const origin = filters.zip ? lookupZip(filters.zip) : null;
  const query = filtersToQuery(filters);

  if (!now) return <DetailSkeleton />;
  if (!event) {
    return <p className="py-20 text-center text-muted">This opportunity is no longer listed.</p>;
  }

  const distance = eventDistance(event, origin);
  const current = isCurrent(event, now);
  // A stale ongoing listing may still be valid, so its signup link stays.
  const showSignup = !event.isCancelled && (current || event.kind === "ongoing");
  const dates =
    event.kind === "event"
      ? { start: new Date(event.startsAt), end: event.endsAt ? new Date(event.endsAt) : null }
      : null;
  const guardian = supervisionLabel(event);
  const precisionNote = locationPrecisionNote(event);
  const availability = availabilityView(event, now);
  const notice = availabilityNotice(availability, event.kind);
  const action = signupAction(event, now);

  return (
    <article className="pt-8">
      <Link
        href={query ? `/?${query}` : "/"}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All opportunities
      </Link>

      <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-3xl bg-surface-muted sm:aspect-[21/8]">
        <EventCover event={event} sizes="(min-width: 1152px) 1104px, 100vw" priority showCredit />
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div>
          <p className="text-sm font-semibold tracking-wide text-brand uppercase">
            {categoryLabel(event.category)}
            <span className="font-medium text-muted normal-case">
              {" "}
              · {event.kind === "event" ? "Dated event" : "Ongoing opportunity"}
            </span>
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
            {event.title}
          </h1>
          <p className="mt-2 text-lg text-muted">Hosted by {event.organizer}</p>

          {event.isCancelled && (
            <Notice tone="warn">
              {event.kind === "event"
                ? "This event has been cancelled by the organizer. Check their site for future dates."
                : "The organizer has paused or ended this opportunity. Check their site for updates."}
            </Notice>
          )}
          {!current &&
            (event.kind === "event" ? (
              <Notice tone="warn">This event has already happened.</Notice>
            ) : (
              <Notice tone="warn">
                These details haven&apos;t been confirmed in a while and may be out of date. Check with the
                organizer before signing up.
              </Notice>
            ))}
          {showSignup && notice && (
            <Notice tone={availability.status === "full" || availability.status === "none-listed" ? "warn" : "info"}>
              {notice}
            </Notice>
          )}

          {/* On small screens the sidebar falls below the description, so the
              actions also appear here; only one copy is ever displayed. */}
          <div className="mt-6 lg:hidden">
            <SignupActions event={event} action={action} showSignup={showSignup} />
          </div>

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
                  <span className="block text-muted">Ongoing program</span>
                </DetailRow>
              ) : (
                dates && (
                  <>
                    <DetailRow icon={CalendarDays} label="Date">
                      {formatLongDateRange(dates.start, event.timeConfirmed ? dates.end : null, event.timeZone)}
                    </DetailRow>
                    <DetailRow icon={Clock} label="Time">
                      {event.timeConfirmed ? (
                        <>
                          {formatTimeRange(dates.start, dates.end, event.timeZone)}
                          <span className="block text-muted">Eastern Time</span>
                        </>
                      ) : (
                        "Not announced yet"
                      )}
                    </DetailRow>
                  </>
                )
              )}
              <DetailRow icon={MapPin} label="Location">
                {event.venueName && <span className="block">{event.venueName}</span>}
                <span className="block text-muted">{event.address ?? event.city}</span>
                {distance !== null && event.locationPrecision !== "multiple" && (
                  <span className="mt-1 block font-medium" title="Straight-line distance from the center of your ZIP code">
                    {distance < 1 ? "" : "About "}
                    {formatDistance(distance)} from {filters.zip}
                  </span>
                )}
                {precisionNote && <span className="mt-1 block text-xs text-muted">{precisionNote}</span>}
              </DetailRow>
              <DetailRow icon={UserRound} label="Age requirement">
                <span className="flex flex-wrap gap-1.5">
                  <AgeLabel event={event} />
                </span>
                {guardian && <span className="mt-2 block font-medium">{guardian}</span>}
                {event.ageNote && <span className="mt-2 block text-muted">{event.ageNote}</span>}
              </DetailRow>
              {showSignup && (
                <DetailRow icon={CircleDot} label="Openings">
                  <AvailabilityBadge view={availability} />
                  <span className="mt-2 block text-muted">{availability.detail}</span>
                  <span className="mt-1 block text-xs text-muted">
                    {availability.unconfirmedOn
                      ? `Last confirmed ${availability.checkedOn}; a check on ${availability.unconfirmedOn} couldn't confirm it.`
                      : availability.checkedOn && !availability.outdated
                      ? `Sign-up page checked ${availability.checkedOn}. Openings change, so confirm on the organizer's site.`
                      : availability.checkedOn
                        ? "Not re-checked recently."
                        : `Not checked by ${site.name}.`}
                  </span>
                </DetailRow>
              )}
            </dl>

            <div className="mt-6 hidden lg:block">
              <SignupActions event={event} action={action} showSignup={showSignup} />
            </div>

            <div className="mt-4 space-y-2 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              <p>
                {site.name} doesn&apos;t register you. Sign-up happens on the organizer&apos;s website, so
                confirm details and age requirements there.
              </p>
              <p>
                {event.lastVerifiedAt && (
                  <>
                    Details checked against the official source on{" "}
                    {formatLongDate(checkedDate(event.lastVerifiedAt), event.timeZone)}.{" "}
                  </>
                )}
                <a
                  href={event.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-brand hover:underline"
                >
                  View source
                  <span className="sr-only"> on the organizer&apos;s site (opens in a new tab)</span>
                </a>
              </p>
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
}

function SignupActions({
  event,
  action,
  showSignup,
}: {
  event: Opportunity;
  action: ReturnType<typeof signupAction>;
  showSignup: boolean;
}) {
  return (
    <div className="space-y-2">
      {showSignup && (
        <a
          href={event.signup.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`press flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-center text-sm font-semibold ${
            action.primary
              ? "bg-brand text-on-brand hover:bg-brand-strong"
              : "border border-brand/40 text-brand-strong hover:bg-brand-soft"
          }`}
        >
          {action.label}
          <ExternalLink aria-hidden className="size-4 shrink-0" />
          <span className="sr-only">(opens the organizer&apos;s site in a new tab)</span>
        </a>
      )}
      {showSignup && action.note && <p className="text-xs leading-relaxed text-muted">{action.note}</p>}
      <FavoriteButton eventId={event.id} title={event.title} variant="full" />
    </div>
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
      <div className="min-w-0">
        <dt className="text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
        <dd className="mt-1 text-ink">{children}</dd>
      </div>
    </div>
  );
}

function Notice({ tone, children }: { tone: "warn" | "info"; children: React.ReactNode }) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <p
      role="status"
      className={`mt-6 flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
        tone === "warn" ? "bg-warn-soft text-warn" : "bg-brand-soft text-brand-strong"
      }`}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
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
