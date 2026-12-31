"use client";

import { ArrowLeft, BadgeCheck, Clock, ExternalLink, MapPin, Navigation, Repeat } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AddToCalendar } from "@/components/add-to-calendar";
import { AgeLabel } from "@/components/age-label";
import { AvailabilityBadge } from "@/components/availability-badge";
import { EventCover, categoryTint } from "@/components/event-cover";
import { Notice } from "@/components/notice";
import { Reveal } from "@/components/reveal";
import { FavoriteButton } from "@/components/favorite-button";
import { PartnerBadge } from "@/components/partner-badge";
import { button, size, textLink } from "@/components/ui";
import { site } from "@/config/site";
import { useNow } from "@/hooks/use-now";
import { supervisionLabel } from "@/lib/age";
import { checkedDate } from "@/lib/availability";
import { canAddToCalendar, CALENDAR_TIME_ZONE } from "@/lib/calendar";
import { categoryLabel } from "@/lib/categories";
import { LOCATION_NOT_ANNOUNCED, locationPrecisionNote } from "@/lib/display";
import { eventDetailModel, type EventDetailModel } from "@/lib/event-detail";
import { getEventById } from "@/lib/events";
import { serviceHoursNote } from "@/data/service-hours";
import { canLogHours, logHoursHref } from "@/lib/hours-prefill";
import { filtersToQuery, parseFilters } from "@/lib/filters";
import { dateKey, formatLongDate, formatLongDateRange, formatMonthDay, formatTimeRange } from "@/lib/time";
import type { Opportunity } from "@/lib/types";
import { lookupZip } from "@/lib/zip";

// Layout ("Night Map"): the title and photo over a soft backdrop made from the
// photo itself (or the category's contour lines), then two columns: the details
// as sections divided by hairlines, and the plan card (when, where, openings and
// the organizer's sign-up link, in one place) that stays in view as you scroll.
//
// Testers missed the sign-up link when it was only in a bar at the bottom of phone
// screens, so the plan card comes right after the title on phones, and the
// Openings section links to sign-up too. On phones and tablets a bar with the same
// link sticks to the bottom of the screen (above the tab bar) whenever the card's
// button isn't on screen. The bar is `sticky` at the end of the article, so once
// the article ends it rests in its own space and never covers the footer.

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
  // Listing photos are often small (about 720px wide), so the photo is shown at a
  // size it holds up at, over a blurred, darkened copy of itself that fills the band.
  const hasPhoto = Boolean(event.image);
  const tint = categoryTint(event.category);

  return (
    <article className="relative isolate pt-3 sm:pt-5">
      <div aria-hidden className="pointer-events-none absolute top-0 left-1/2 -z-10 h-[36rem] w-screen -translate-x-1/2 overflow-hidden">
        {hasPhoto ? (
          <Image
            src={event.image!.url}
            alt=""
            fill
            sizes="256px"
            className="scale-125 object-cover opacity-35 blur-3xl saturate-150"
          />
        ) : (
          <div className="contours absolute inset-0 [mask-position:40%_30%]" style={{ color: `rgb(${tint} / 0.2)` }} />
        )}
        <div className="absolute inset-0 bg-linear-to-b from-bg/40 via-bg/55 to-bg" />
      </div>

      <Link
        href={query ? `/?${query}` : "/"}
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-bg/50 pr-4 pl-3 text-sm font-medium text-muted backdrop-blur-md transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All opportunities
      </Link>

      {/* One column on phones (grid-cols-1 keeps a long title from widening the
          page); title and photo side by side from `lg`. */}
      <header
        className={`mt-3 grid grid-cols-1 gap-6 sm:mt-5 lg:items-end lg:gap-12 ${
          hasPhoto ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]" : ""
        }`}
      >
        {/* Full width on phones; a rounded frame from `sm` up. Desaturated when
            cancelled, like the event cards. */}
        {hasPhoto && (
          <div
            className={`rise relative -mx-4 aspect-[16/10] overflow-hidden bg-surface-muted sm:mx-0 sm:aspect-[21/9] sm:rounded-[1.75rem] sm:shadow-float lg:order-2 lg:aspect-[4/3] ${
              event.isCancelled ? "grayscale" : ""
            }`}
          >
            <EventCover event={event} sizes="(min-width: 1024px) 520px, 100vw" priority showCredit morph />
          </div>
        )}

        <div className={`rise min-w-0 lg:order-1 ${hasPhoto ? "" : "max-w-4xl pt-4 sm:pt-8"}`} style={{ "--i": 1 } as React.CSSProperties}>
          <p className="label-mono text-subtle">
            {categoryLabel(event.category)} · {event.kind === "event" ? "Dated event" : "Ongoing opportunity"}
          </p>
          <h1 className="font-display mt-3 text-[2.25rem] leading-[1.02] text-balance text-ink sm:text-5xl lg:text-[3.5rem]">
            {event.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-base text-muted sm:text-lg">Hosted by {event.organizer}</p>
            <PartnerBadge organizer={event.organizer} />
          </div>

          {model.notices.length > 0 && (
            <div className="mt-5 space-y-2">
              {model.notices.map((n) => (
                <Notice key={n.text} tone={n.tone} role="status" className="font-medium">
                  {n.text}
                </Notice>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Phones: the plan card first, then the details. From `lg`: details on the
          left, the plan card on the right, staying in view. */}
      <div className="mt-8 grid grid-cols-1 gap-x-14 gap-y-10 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:self-start">
          <PlanCard buttonRef={signupButton} event={event} model={model} canLog={canLogHours(event, now)} now={now} />
        </div>

        <Reveal when="always" className="min-w-0 divide-y divide-line lg:col-start-1 lg:row-start-1 [&>section]:py-7 [&>section:first-child]:pt-0">
          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="label-mono text-subtle">
              About this opportunity
            </h2>
            <p className="mt-3 text-xl leading-snug font-medium tracking-[-0.01em] text-pretty text-ink">{event.summary}</p>
            <p className="mt-4 max-w-prose leading-relaxed text-pretty text-muted">{event.description}</p>
            {event.tags.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2" aria-label="Tags">
                {event.tags.map((tag) => (
                  <li key={tag} className="rounded-full bg-raised px-3 py-1 text-sm text-muted shadow-[inset_0_0_0_1px_var(--line)]">
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <AgesSection event={event} />
          <WhereSection event={event} model={model} />
          {model.showSignup && <OpeningsSection event={event} model={model} />}

          <section aria-label="About this information" className="space-y-2 text-sm leading-relaxed text-subtle">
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
          </section>
        </Reveal>
      </div>

      {/* Phones and tablets: whenever the card's button is off screen, the action stays in reach. */}
      {model.showSignup && !buttonInView && (
        <div className="sticky bottom-[var(--tabbar-h)] z-20 -mx-4 mt-10 border-t border-line-strong bg-[rgb(14_17_22/0.9)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-lg sm:-mx-6 sm:px-6 lg:hidden">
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
 * The plan card: when and where, then "How to sign up" (what we know about
 * openings, where registration happens and the organizer's own link for this
 * listing), Save, Add to calendar and Log hours. Without a usable link (cancelled, ended, or no
 * working URL) the notices above say why, and only Save, Add to calendar (for a role that is still on) and Log hours remain.
 */
function PlanCard({
  buttonRef,
  event,
  model,
  canLog,
  now,
}: {
  /** Attached to the sign-up button's wrapper, so the phone bar can tell when it's off screen. */
  buttonRef: React.Ref<HTMLDivElement>;
  event: Opportunity;
  model: EventDetailModel;
  /** Whether to offer "Log hours": ongoing roles, and events that have started. */
  canLog: boolean;
  now: Date;
}) {
  const calendar = canAddToCalendar(event, now) && (
    <AddToCalendar key={event.id} event={event} today={dateKey(now, CALENDAR_TIME_ZONE)} />
  );
  return (
    <div className="panel rounded-[1.5rem] p-5 shadow-float sm:p-6">
      <WhenSummary event={event} />
      <div className="mt-4 flex items-start gap-3 border-t border-line pt-4 text-sm">
        <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
        <p className="min-w-0">
          <span className="block font-medium text-ink">
            {event.locationPrecision === "undisclosed" ? LOCATION_NOT_ANNOUNCED : (event.venueName ?? event.city)}
          </span>
          <span className="block text-muted">
            {event.locationPrecision === "undisclosed" || event.venueName ? event.city : (event.address ?? null)}
            {model.distanceLabel && <span className="block">{model.distanceLabel}</span>}
          </span>
        </p>
      </div>

      {model.showSignup ? (
        <section aria-labelledby="signup-heading" className="mt-4 border-t border-line pt-4">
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
          <div ref={buttonRef} className="mt-4">
            <SignupLink event={event} model={model} className="w-full" />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Registration is on {event.signup.site}, not on {site.name}.{model.action.note ? ` ${model.action.note}` : ""}
          </p>
          <ServiceHoursNote event={event} />
          <div className="mt-4 space-y-2">
            <FavoriteButton eventId={event.id} title={event.title} variant="full" />
            {calendar}
            {canLog && <LogHoursLink event={event} />}
          </div>
        </section>
      ) : (
        <div className="mt-4 space-y-2 border-t border-line pt-4">
          <FavoriteButton eventId={event.id} title={event.title} variant="full" />
          {calendar}
          {canLog && <LogHoursLink event={event} />}
        </div>
      )}
    </div>
  );
}

/** The date tile and the full date and time, or the schedule of an ongoing role. */
export function WhenSummary({ event }: { event: Opportunity }) {
  if (event.kind === "ongoing") {
    return (
      <div className="flex items-start gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-raised text-muted shadow-[inset_0_0_0_1px_var(--line-strong)]">
          <Repeat aria-hidden className="size-6" />
        </span>
        <p className="min-w-0 text-sm">
          <span className="block font-medium text-ink">{event.schedule}</span>
          <span className="mt-0.5 block text-muted">Ongoing program</span>
        </p>
      </div>
    );
  }
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  const { month, day } = formatMonthDay(start, event.timeZone);
  return (
    <div className="flex items-center gap-4">
      <span aria-hidden className="flex w-16 shrink-0 flex-col items-center rounded-2xl bg-raised py-2.5 shadow-[inset_0_0_0_1px_var(--line-strong)]">
        <span className="label-mono text-brand-strong">{month}</span>
        <span className="font-display mt-0.5 text-[1.875rem] leading-none tabular-nums">{day}</span>
      </span>
      <p className="min-w-0 text-sm">
        <span className="block font-medium text-ink">
          {formatLongDateRange(start, event.timeConfirmed ? end : null, event.timeZone)}
        </span>
        {event.timeConfirmed ? (
          <span className="block text-muted">{formatTimeRange(start, end, event.timeZone)} · Eastern Time</span>
        ) : (
          <span className="block text-muted">Time not announced yet</span>
        )}
      </p>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="label-mono text-subtle">
        {title}
      </h2>
      <div className="mt-3 text-[0.9375rem] leading-relaxed text-ink">{children}</div>
    </section>
  );
}

export function AgesSection({ event }: { event: Opportunity }) {
  const guardian = supervisionLabel(event);
  return (
    <Section id="ages-heading" title="Who can come">
      <span className="flex flex-wrap gap-1.5">
        <AgeLabel event={event} />
      </span>
      {guardian && <p className="mt-3 font-semibold">{guardian}</p>}
      {event.ageNote && <p className="mt-1 max-w-prose text-muted">{event.ageNote}</p>}
    </Section>
  );
}

function WhereSection({ event, model }: { event: Opportunity; model: EventDetailModel }) {
  const precisionNote = locationPrecisionNote(event);
  const { distanceLabel, distanceNote, directions } = model;
  return (
    <Section id="where-heading" title="Where">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0">
          {event.locationPrecision === "undisclosed" && <p className="font-semibold">{LOCATION_NOT_ANNOUNCED}</p>}
          {event.venueName && <p className="font-semibold">{event.venueName}</p>}
          <p className="text-muted">{event.address ?? event.city}</p>
          {distanceLabel && <p className="mt-1 font-medium">{distanceLabel}</p>}
          {distanceNote && <p className="text-xs text-subtle">{distanceNote}</p>}
          {precisionNote && <p className="mt-1 max-w-prose text-xs text-subtle">{precisionNote}</p>}
        </div>
        {/* Only to a verified address or venue: never to an approximate point. */}
        {directions && (
          <div className="flex flex-wrap gap-2">
            <a href={directions.google} target="_blank" rel="noopener noreferrer" className={`${button.secondary} ${size.sm}`}>
              <Navigation aria-hidden className="size-3.5" />
              Google Maps<span className="sr-only"> directions to {directions.destination} (opens in a new tab)</span>
            </a>
            <a href={directions.apple} target="_blank" rel="noopener noreferrer" className={`${button.secondary} ${size.sm}`}>
              <Navigation aria-hidden className="size-3.5" />
              Apple Maps<span className="sr-only"> directions to {directions.destination} (opens in a new tab)</span>
            </a>
          </div>
        )}
      </div>
    </Section>
  );
}

function OpeningsSection({ event, model }: { event: Opportunity; model: EventDetailModel }) {
  const { availability, action } = model;
  return (
    <Section id="openings-heading" title="Openings and sign-up">
      <p className="max-w-prose text-muted">{availability.detail}</p>
      <p className="mt-1 text-xs text-subtle">
        {availability.unconfirmedOn
          ? `Last confirmed ${availability.checkedOn}; a check on ${availability.unconfirmedOn} couldn't confirm it.`
          : availability.checkedOn && !availability.outdated
            ? `Sign-up page checked ${availability.checkedOn}. Openings change, so confirm on the organizer's site.`
            : availability.checkedOn
              ? "Not re-checked recently."
              : `Not checked by ${site.name}.`}
      </p>
      {/* The same organizer link as the plan card, next to what we know about openings. */}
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
    </Section>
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

export function DetailSkeleton() {
  return (
    <div className="pt-3 sm:pt-5" aria-hidden>
      <div className="h-10 w-40 animate-pulse rounded-full bg-surface-muted" />
      <div className="mt-3 grid gap-6 sm:mt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:items-end lg:gap-12">
        <div className="-mx-4 aspect-[16/10] animate-pulse bg-surface-muted sm:mx-0 sm:aspect-[21/9] sm:rounded-[1.75rem] lg:order-2 lg:aspect-[4/3]" />
        <div className="space-y-4 lg:order-1">
          <div className="h-3 w-40 animate-pulse rounded-full bg-surface-muted" />
          <div className="h-12 w-4/5 animate-pulse rounded-2xl bg-surface-muted" />
          <div className="h-5 w-1/2 animate-pulse rounded-full bg-surface-muted" />
        </div>
      </div>
      <div className="mt-8 grid gap-10 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_23rem] lg:gap-14">
        <div className="h-80 animate-pulse rounded-[1.5rem] bg-surface lg:col-start-2 lg:row-start-1" />
        <div className="space-y-4 lg:col-start-1 lg:row-start-1">
          <div className="h-3 w-44 animate-pulse rounded-full bg-surface-muted" />
          <div className="h-6 w-full animate-pulse rounded-full bg-surface-muted" />
          <div className="h-24 w-full animate-pulse rounded-2xl bg-surface-muted" />
        </div>
      </div>
    </div>
  );
}
