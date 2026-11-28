"use client";

import {
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Clock,
  CircleDot,
  ExternalLink,
  MapPin,
  Repeat,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AgeLabel } from "@/components/age-label";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EventCover } from "@/components/event-cover";
import { Notice } from "@/components/notice";
import { Reveal } from "@/components/reveal";
import { FavoriteButton } from "@/components/favorite-button";
import { button, size, textLink } from "@/components/ui";
import { site } from "@/config/site";
import { useNow } from "@/hooks/use-now";
import { supervisionLabel } from "@/lib/age";
import { checkedDate } from "@/lib/availability";
import { categoryLabel } from "@/lib/categories";
import { LOCATION_NOT_ANNOUNCED, locationPrecisionNote } from "@/lib/display";
import { eventDetailModel, type EventDetailModel } from "@/lib/event-detail";
import { getEventById } from "@/lib/events";
import { serviceHoursNote } from "@/data/service-hours";
import { canLogHours, logHoursHref } from "@/lib/hours-prefill";
import { filtersToQuery, parseFilters } from "@/lib/filters";
import { formatLongDate, formatLongDateRange, formatTimeRange } from "@/lib/time";
import type { Opportunity } from "@/lib/types";
import { lookupZip } from "@/lib/zip";

// Layout: the cover and title, then "How to sign up" (the organizer's own sign-up
// link, with what we know about openings), then the facts as tiles, then the
// description. Testers missed the sign-up link when it was only in a bar at the
// bottom of phone screens, so the panel is near the top on every screen size, and
// the Openings tile links to sign-up too. On phones and tablets a bar with the
// same link sticks to the bottom of the screen whenever the panel's button isn't
// on screen (below the fold on a short phone, or scrolled past). The bar is
// `sticky` at the end of the article, so once the article ends it rests in its
// own space and never covers the footer.

export function EventDetail({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const now = useNow();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const event = getEventById(id);
  const origin = filters.zip ? lookupZip(filters.zip) : null;
  const query = filtersToQuery(filters);
  const signupButton = useRef<HTMLDivElement>(null);
  // Whether the panel's sign-up button is on screen; the phone bar only appears when it isn't.
  // Without IntersectionObserver, the bar always shows, as it did before.
  const [buttonInView, setButtonInView] = useState(() => typeof IntersectionObserver !== "undefined");
  useEffect(() => {
    const el = signupButton.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setButtonInView(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, [now, id]);

  if (!now) return <DetailSkeleton />;
  if (!event) {
    return <p className="py-20 text-center text-muted">This opportunity is no longer listed.</p>;
  }

  const model = eventDetailModel(event, now, origin, filters.zip);
  // Without the organizer's own photo, a large stand-in panel would push the title
  // and sign-up below the fold for nothing, so the header is title and sign-up side
  // by side instead.
  const hasPhoto = Boolean(event.image);
  const signupPanel = (
    <SignupPanel
      buttonRef={signupButton}
      event={event}
      model={model}
      canLog={canLogHours(event, now)}
      className={hasPhoto ? "mt-6" : ""}
    />
  );

  return (
    <article className="pt-4 sm:pt-6">
      <Link
        href={query ? `/?${query}` : "/"}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg text-sm font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All opportunities
      </Link>

      {/* One column on phones (grid-cols-1 keeps a long sign-up label from widening
          the page); two from `lg`. */}
      <header
        className={`mt-2 grid grid-cols-1 gap-6 sm:mt-4 lg:gap-12 ${
          hasPhoto
            ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center"
            : "lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start"
        }`}
      >
        {/* Full width on phones; a rounded frame from `sm` up. Desaturated when
            cancelled, like the event cards. */}
        {hasPhoto && (
          <div
            className={`rise relative -mx-4 aspect-[16/10] overflow-hidden bg-surface-muted sm:mx-0 sm:aspect-[21/9] sm:rounded-3xl lg:aspect-[4/3] ${
              event.isCancelled ? "grayscale" : ""
            }`}
          >
            <EventCover event={event} sizes="(min-width: 1024px) 600px, 100vw" priority showCredit />
          </div>
        )}

        <div className={`rise min-w-0 ${hasPhoto ? "" : "lg:pt-2"}`} style={{ "--i": 1 } as React.CSSProperties}>
          <p className="label-mono text-subtle">
            <span className="text-brand-strong">{categoryLabel(event.category)}</span> ·{" "}
            {event.kind === "event" ? "Dated event" : "Ongoing opportunity"}
          </p>
          <h1 className="mt-2 text-[1.75rem] leading-tight font-bold tracking-[-0.02em] text-balance text-ink sm:text-4xl lg:text-[2.5rem]">
            {event.title}
          </h1>
          <p className="mt-2 text-base text-muted sm:text-lg">Hosted by {event.organizer}</p>

          {model.notices.length > 0 && (
            <div className="mt-5 space-y-2">
              {model.notices.map((n) => (
                <Notice key={n.text} tone={n.tone} role="status" className="font-medium">
                  {n.text}
                </Notice>
              ))}
            </div>
          )}

          {hasPhoto && signupPanel}
        </div>
        {!hasPhoto && signupPanel}
      </header>

      <Reveal as="section" when="always" aria-labelledby="facts-heading" className="mt-10 lg:mt-14">
        <h2 id="facts-heading" className="sr-only">
          Details
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <WhenTile event={event} />
          <WhereTile event={event} model={model} />
          <AgesTile event={event} />
          {model.showSignup && <OpeningsTile event={event} model={model} />}
        </dl>
      </Reveal>

      <Reveal as="section" when="always" index={1} aria-labelledby="about-heading" className="mt-10 max-w-3xl lg:mt-14">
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
      </Reveal>

      {/* Phones and tablets: whenever the panel's button is off screen, the action stays in reach. */}
      {model.showSignup && !buttonInView && (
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

/**
 * The organizer's sign-up link. Solid electric blue only when we've confirmed sign-up
 * is open (or has a waitlist); otherwise a blue outline, so an unconfirmed action
 * never looks as certain as a confirmed one.
 */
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
      data-signup={model.action.primary ? "confirmed" : "unconfirmed"}
      className={`${model.action.primary ? button.primary : button.outline} h-12 min-w-0 px-5 text-center ${className}`}
    >
      <span className="min-w-0 truncate">{model.action.label}</span>
      <ExternalLink aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">(opens {event.signup.site} in a new tab)</span>
    </a>
  );
}

/**
 * "How to sign up": what we know about openings, where registration happens, and
 * the organizer's own link for this listing. Without a usable link (cancelled,
 * ended, or no working URL) the notices above say why, and only Save remains.
 */
function SignupPanel({
  buttonRef,
  event,
  model,
  canLog,
  className = "",
}: {
  /** Attached to the sign-up button's wrapper, so the phone bar can tell when it's off screen. */
  buttonRef: React.Ref<HTMLDivElement>;
  event: Opportunity;
  model: EventDetailModel;
  /** Whether to offer "Log hours": ongoing roles, and events that have started. */
  canLog: boolean;
  className?: string;
}) {
  if (!model.showSignup) {
    return (
      <div className={`min-w-0 ${className}`}>
        <FavoriteButton eventId={event.id} title={event.title} variant="full" />
        {canLog && <LogHoursLink event={event} />}
      </div>
    );
  }
  return (
    <section aria-labelledby="signup-heading" className={`panel min-w-0 p-4 sm:p-5 ${className}`}>
      <h2 id="signup-heading" className="label-mono text-subtle">
        How to sign up
      </h2>
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-muted">
        <AvailabilityBadge view={model.availability} />
        {model.availability.checkedOn && !model.availability.outdated && !model.availability.unconfirmedOn && (
          <span>Checked {model.availability.checkedOn}</span>
        )}
      </div>
      {/* The button comes before the explanation so it's on screen sooner on phones. */}
      <div ref={buttonRef} className="mt-3">
        <SignupLink event={event} model={model} className="w-full" />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Registration is on {event.signup.site}, not on {site.name}.{model.action.note ? ` ${model.action.note}` : ""}
      </p>
      <ServiceHoursNote event={event} />
      <div className="mt-3 space-y-2">
        <FavoriteButton eventId={event.id} title={event.title} variant="full" />
        {canLog && <LogHoursLink event={event} />}
      </div>
    </section>
  );
}

/** What the organization says about documenting volunteer hours, when it says so. */
function ServiceHoursNote({ event }: { event: Opportunity }) {
  const note = serviceHoursNote(event);
  if (!note) return null;
  return (
    <p className="mt-3 flex items-start gap-2 rounded-xl border border-brand/25 bg-brand-soft/60 px-3 py-2.5 text-sm text-ink">
      <BadgeCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-strong" />
      <span>
        <span className="font-semibold">Service hours: </span>
        {note}
      </span>
    </p>
  );
}

/** Opens the hour tracker with this opportunity filled in. A low-emphasis action. */
function LogHoursLink({ event }: { event: Opportunity }) {
  return (
    <Link href={logHoursHref(event.id)} className={`${button.ghost} ${size.md} mt-2 w-full`}>
      <Clock aria-hidden className="size-4" />
      Log hours<span className="sr-only"> for {event.title}</span>
    </Link>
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

function WhereTile({ event, model }: { event: Opportunity; model: EventDetailModel }) {
  const precisionNote = locationPrecisionNote(event);
  const { distanceLabel, distanceNote, directions } = model;
  return (
    <Tile icon={MapPin} label="Where">
      {event.locationPrecision === "undisclosed" && <span className="block font-medium">{LOCATION_NOT_ANNOUNCED}</span>}
      {event.venueName && <span className="block font-medium">{event.venueName}</span>}
      <span className="block text-muted">{event.address ?? event.city}</span>
      {distanceLabel && <span className="mt-1 block font-medium">{distanceLabel}</span>}
      {distanceNote && <span className="block text-xs text-subtle">{distanceNote}</span>}
      {precisionNote && <span className="mt-1 block text-xs text-subtle">{precisionNote}</span>}
      {/* Only to a verified address or venue: never to an approximate point. */}
      {directions && (
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-muted">Directions:</span>
          <a href={directions.google} target="_blank" rel="noopener noreferrer" className={textLink}>
            Google Maps<span className="sr-only"> to {directions.destination} (opens in a new tab)</span>
          </a>
          <a href={directions.apple} target="_blank" rel="noopener noreferrer" className={textLink}>
            Apple Maps<span className="sr-only"> to {directions.destination} (opens in a new tab)</span>
          </a>
        </span>
      )}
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

function OpeningsTile({ event, model }: { event: Opportunity; model: EventDetailModel }) {
  const { availability, action } = model;
  return (
    <Tile icon={CircleDot} label="Openings & sign-up">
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
      {/* The same organizer link as "How to sign up", next to what we know about openings. */}
      <a
        href={model.signupHref!}
        target="_blank"
        rel="noopener noreferrer"
        className={`${textLink} mt-3 inline-flex items-center gap-1.5`}
      >
        {action.label}
        <ExternalLink aria-hidden className="size-3.5 shrink-0" />
        <span className="sr-only">(opens {event.signup.site} in a new tab)</span>
      </a>
    </Tile>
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
