"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CircleDot,
  ExternalLink,
  Info,
  MapPin,
  Repeat,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { AgeLabel } from "@/components/age-label";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EventCover } from "@/components/event-cover";
import { FavoriteButton } from "@/components/favorite-button";
import { button } from "@/components/ui";
import { site } from "@/config/site";
import { useNow } from "@/hooks/use-now";
import { supervisionLabel } from "@/lib/age";
import { checkedDate } from "@/lib/availability";
import { categoryLabel } from "@/lib/categories";
import { locationPrecisionNote } from "@/lib/display";
import { eventDetailModel, type EventDetailModel } from "@/lib/event-detail";
import { getEventById } from "@/lib/events";
import { filtersToQuery, parseFilters } from "@/lib/filters";
import { formatLongDate, formatLongDateRange, formatTimeRange } from "@/lib/time";
import type { Opportunity } from "@/lib/types";
import { lookupZip } from "@/lib/zip";

// Layout: the cover and title first, then the facts as tiles, then the
// description. The sign-up action appears once per screen size: beside the title
// on wide screens, and in a bar that sticks to the bottom of the screen on
// phones and tablets. The bar is `sticky` at the end of the article, so once the
// article ends it rests in its own space and never covers the footer.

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

  const model = eventDetailModel(event, now, origin, filters.zip);

  return (
    <article className="pt-4 sm:pt-6">
      <Link
        href={query ? `/?${query}` : "/"}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg text-sm font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All opportunities
      </Link>

      <header className="mt-2 grid gap-6 sm:mt-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
        {/* Full width on phones; a rounded frame from `sm` up. Desaturated when
            cancelled, like the event cards. */}
        <div
          className={`relative -mx-4 aspect-[16/10] overflow-hidden bg-surface-muted sm:mx-0 sm:aspect-[21/9] sm:rounded-3xl lg:aspect-[4/3] ${
            event.isCancelled ? "grayscale" : ""
          }`}
        >
          <EventCover event={event} sizes="(min-width: 1024px) 600px, 100vw" priority showCredit />
        </div>

        <div>
          <p className="label-mono text-subtle">
            {categoryLabel(event.category)} · {event.kind === "event" ? "Dated event" : "Ongoing opportunity"}
          </p>
          <h1 className="mt-2 text-[1.75rem] leading-tight font-bold tracking-[-0.02em] text-balance text-ink sm:text-4xl lg:text-[2.5rem]">
            {event.title}
          </h1>
          <p className="mt-2 text-base text-muted sm:text-lg">Hosted by {event.organizer}</p>

          {model.notices.length > 0 && (
            <div className="mt-5 space-y-2">
              {model.notices.map((n) => (
                <Notice key={n.text} tone={n.tone}>
                  {n.text}
                </Notice>
              ))}
            </div>
          )}

          {/* Wide screens: the one sign-up action, beside the title. */}
          <div className="mt-6 hidden lg:block">
            <ActionPanel event={event} model={model} />
          </div>
          {/* Narrow screens without a sign-up bar still need a way to save. */}
          {!model.showSignup && (
            <div className="mt-6 lg:hidden">
              <FavoriteButton eventId={event.id} title={event.title} variant="full" />
            </div>
          )}
        </div>
      </header>

      <section aria-labelledby="facts-heading" className="mt-10 lg:mt-14">
        <h2 id="facts-heading" className="sr-only">
          Details
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <WhenTile event={event} />
          <WhereTile event={event} distanceLabel={model.distanceLabel} />
          <AgesTile event={event} />
          {model.showSignup && <OpeningsTile model={model} />}
        </dl>
      </section>

      <section aria-labelledby="about-heading" className="mt-10 max-w-3xl lg:mt-14">
        <h2 id="about-heading" className="label-mono text-subtle">
          About this opportunity
        </h2>
        <p className="mt-3 text-lg text-pretty text-ink">{event.summary}</p>
        <p className="mt-4 leading-relaxed text-pretty text-muted">{event.description}</p>
        {event.tags.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Tags">
            {event.tags.map((tag) => (
              <li key={tag} className="rounded-full border border-line px-3 py-1 text-sm text-muted">
                {tag}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-8 space-y-2 border-t border-line pt-5 text-sm leading-relaxed text-subtle">
          <p>
            {site.name} doesn&apos;t register you. Sign-up happens on the organizer&apos;s website, so confirm
            details and age requirements there.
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
              className="font-medium text-brand-strong underline-offset-4 hover:underline"
            >
              View source
              <span className="sr-only"> on the organizer&apos;s site (opens in a new tab)</span>
            </a>
          </p>
        </div>
      </section>

      {/* Phones and tablets: the sign-up action stays in reach while reading. */}
      {model.showSignup && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-10 border-t border-line bg-bg/90 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:-mx-6 sm:px-6 lg:hidden">
          <div className="flex items-center gap-2">
            <SignupLink event={event} model={model} className="min-w-0 flex-1" />
            <FavoriteButton eventId={event.id} title={event.title} />
          </div>
        </div>
      )}
    </article>
  );
}

/** The organizer's sign-up link: solid when sign-up is open, outlined otherwise. */
function SignupLink({
  event,
  model,
  className = "",
}: {
  event: Opportunity;
  model: EventDetailModel;
  className?: string;
}) {
  return (
    <a
      href={model.signupHref!}
      target="_blank"
      rel="noopener noreferrer"
      className={`${model.action.primary ? button.primary : `${button.secondary} border-brand/50 text-brand-strong`} h-12 px-5 text-center ${className}`}
    >
      <span className="truncate">{model.action.label}</span>
      <ExternalLink aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">(opens {event.signup.site} in a new tab)</span>
    </a>
  );
}

function ActionPanel({ event, model }: { event: Opportunity; model: EventDetailModel }) {
  return (
    <div className="space-y-3">
      {model.showSignup && (
        <>
          <div className="flex items-center gap-2 text-sm text-muted">
            <AvailabilityBadge view={model.availability} />
            {model.availability.checkedOn && !model.availability.outdated && !model.availability.unconfirmedOn && (
              <span>Checked {model.availability.checkedOn}</span>
            )}
          </div>
          <SignupLink event={event} model={model} className="w-full" />
          {model.action.note && <p className="text-sm leading-relaxed text-muted">{model.action.note}</p>}
        </>
      )}
      <FavoriteButton eventId={event.id} title={event.title} variant="full" />
    </div>
  );
}

function Tile({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <dt className="label-mono flex items-center gap-2 text-subtle">
        <Icon aria-hidden className="size-4" />
        {label}
      </dt>
      <dd className="mt-2.5 text-sm leading-relaxed text-ink">{children}</dd>
    </div>
  );
}

function WhenTile({ event }: { event: Opportunity }) {
  if (event.kind === "ongoing") {
    return (
      <Tile icon={Repeat} label="Schedule">
        {event.schedule}
        <span className="mt-1 block text-muted">Ongoing program</span>
      </Tile>
    );
  }
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  return (
    <Tile icon={CalendarDays} label="When">
      <span className="block font-medium">
        {formatLongDateRange(start, event.timeConfirmed ? end : null, event.timeZone)}
      </span>
      {event.timeConfirmed ? (
        <span className="block text-muted">{formatTimeRange(start, end, event.timeZone)} · Eastern Time</span>
      ) : (
        <span className="block text-muted">Time not announced yet</span>
      )}
    </Tile>
  );
}

function WhereTile({ event, distanceLabel }: { event: Opportunity; distanceLabel: string | null }) {
  const precisionNote = locationPrecisionNote(event);
  return (
    <Tile icon={MapPin} label="Where">
      {event.venueName && <span className="block font-medium">{event.venueName}</span>}
      <span className="block text-muted">{event.address ?? event.city}</span>
      {distanceLabel && (
        <span className="mt-1 block font-medium" title="Straight-line distance from the center of your ZIP code">
          {distanceLabel}
        </span>
      )}
      {precisionNote && <span className="mt-1 block text-xs text-subtle">{precisionNote}</span>}
    </Tile>
  );
}

function AgesTile({ event }: { event: Opportunity }) {
  const guardian = supervisionLabel(event);
  return (
    <Tile icon={UserRound} label="Ages">
      <span className="flex flex-wrap gap-1.5">
        <AgeLabel event={event} />
      </span>
      {guardian && <span className="mt-2 block font-medium">{guardian}</span>}
      {event.ageNote && <span className="mt-2 block text-muted">{event.ageNote}</span>}
    </Tile>
  );
}

function OpeningsTile({ model }: { model: EventDetailModel }) {
  const { availability, action } = model;
  return (
    <Tile icon={CircleDot} label="Openings">
      <AvailabilityBadge view={availability} />
      <span className="mt-2 block text-muted">{availability.detail}</span>
      <span className="mt-1 block text-xs text-subtle">
        {availability.unconfirmedOn
          ? `Last confirmed ${availability.checkedOn}; a check on ${availability.unconfirmedOn} couldn't confirm it.`
          : availability.checkedOn && !availability.outdated
            ? `Sign-up page checked ${availability.checkedOn}. Openings change, so confirm on the organizer's site.`
            : availability.checkedOn
              ? "Not re-checked recently."
              : `Not checked by ${site.name}.`}
      </span>
      {/* On wide screens this note sits under the sign-up button instead. */}
      {action.note && <span className="mt-2 block text-muted lg:hidden">{action.note}</span>}
    </Tile>
  );
}

function Notice({ tone, children }: { tone: "warn" | "info"; children: React.ReactNode }) {
  const Icon = tone === "warn" ? AlertTriangle : Info;
  return (
    <p
      role="status"
      className={`flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
        tone === "warn" ? "bg-warn-soft text-warn" : "bg-surface-muted text-ink"
      }`}
    >
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${tone === "info" ? "text-muted" : ""}`} />
      {children}
    </p>
  );
}

export function DetailSkeleton() {
  return (
    <div className="pt-4 sm:pt-6" aria-hidden>
      <div className="h-10 w-36 animate-pulse rounded-full bg-surface-muted" />
      <div className="mt-2 grid gap-6 sm:mt-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
        <div className="-mx-4 aspect-[16/10] animate-pulse bg-surface-muted sm:mx-0 sm:aspect-[21/9] sm:rounded-3xl lg:aspect-[4/3]" />
        <div className="space-y-4">
          <div className="h-3 w-40 animate-pulse rounded-full bg-surface-muted" />
          <div className="h-9 w-4/5 animate-pulse rounded-full bg-surface-muted" />
          <div className="h-5 w-1/2 animate-pulse rounded-full bg-surface-muted" />
          <div className="hidden h-12 animate-pulse rounded-xl bg-surface-muted lg:block" />
        </div>
      </div>
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}
