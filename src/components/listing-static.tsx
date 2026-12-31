import { ArrowLeft, ExternalLink, MapPin } from "lucide-react";
import Link from "next/link";
import { AgesSection, WhenSummary } from "@/components/event-detail";
import { EventCover } from "@/components/event-cover";
import { PartnerBadge } from "@/components/partner-badge";
import { textLink } from "@/components/ui";
import { site } from "@/config/site";
import { checkedDate } from "@/lib/availability";
import { categoryLabel } from "@/lib/categories";
import { LOCATION_NOT_ANNOUNCED, locationPrecisionNote } from "@/lib/display";
import { formatLongDate } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

/**
 * A listing's page as it's prerendered, before the browser takes over: the facts
 * that don't depend on today's date (title, organizer, photo, when, where, ages,
 * description, source), laid out like EventDetail. It's the page's real content,
 * so search engines read it in the HTML and visitors see it at once instead of a
 * skeleton. EventDetail then replaces it with the full page: openings, notices
 * (such as "this event has ended"), distance and the sign-up actions, which all
 * depend on the current time or the visitor's search.
 */
export function ListingStatic({ event }: { event: Opportunity }) {
  const hasPhoto = Boolean(event.image);
  const precisionNote = locationPrecisionNote(event);
  return (
    <article className="relative isolate pt-3 sm:pt-5">
      <Link
        href="/"
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-bg/50 pr-4 pl-3 text-sm font-medium text-muted backdrop-blur-md transition-colors hover:text-ink"
      >
        <ArrowLeft aria-hidden className="size-4" />
        All opportunities
      </Link>

      <header
        className={`mt-3 grid grid-cols-1 gap-6 sm:mt-5 lg:items-end lg:gap-12 ${
          hasPhoto ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]" : ""
        }`}
      >
        {hasPhoto && (
          <div className="relative -mx-4 aspect-[16/10] overflow-hidden bg-surface-muted sm:mx-0 sm:aspect-[21/9] sm:rounded-[1.75rem] sm:shadow-float lg:order-2 lg:aspect-[4/3]">
            <EventCover event={event} sizes="(min-width: 1024px) 520px, 100vw" priority showCredit />
          </div>
        )}
        <div className={`min-w-0 lg:order-1 ${hasPhoto ? "" : "max-w-4xl pt-4 sm:pt-8"}`}>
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
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-x-14 gap-y-10 lg:mt-14 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1 lg:self-start">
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
                </span>
              </p>
            </div>
            <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted">
              Registration is on {event.signup.site}, not on {site.name}.
            </p>
          </div>
        </div>

        <div className="min-w-0 divide-y divide-line lg:col-start-1 lg:row-start-1 [&>section]:py-7 [&>section:first-child]:pt-0">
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

          <section aria-labelledby="where-heading">
            <h2 id="where-heading" className="label-mono text-subtle">
              Where
            </h2>
            <div className="mt-3 text-[0.9375rem] leading-relaxed text-ink">
              {event.locationPrecision === "undisclosed" && <p className="font-semibold">{LOCATION_NOT_ANNOUNCED}</p>}
              {event.venueName && <p className="font-semibold">{event.venueName}</p>}
              <p className="text-muted">{event.address ?? event.city}</p>
              {precisionNote && <p className="mt-1 max-w-prose text-xs text-subtle">{precisionNote}</p>}
            </div>
          </section>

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
              <a href={event.sourceUrl} target="_blank" rel="noopener noreferrer" className={`${textLink} inline-flex items-center gap-1`}>
                View source
                <ExternalLink aria-hidden className="size-3.5" />
                <span className="sr-only"> on the organizer&apos;s site (opens in a new tab)</span>
              </a>
            </p>
          </section>
        </div>
      </div>
    </article>
  );
}
