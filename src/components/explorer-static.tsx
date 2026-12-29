"use client";

import Link from "next/link";
import { EventCard } from "@/components/event-card";
import { DaySection } from "@/components/explorer";
import { ExplorerControlsSkeleton, ResultsSkeleton } from "@/components/skeletons";
import { textLink } from "@/components/ui";
import { site } from "@/config/site";
import { groupByDay } from "@/lib/day-groups";
import { getEvents } from "@/lib/events";
import { applyFilters, DEFAULT_FILTERS } from "@/lib/filters";

/**
 * The home page's results as they're prerendered, before the browser takes over: the
 * first page of listings in date order, as of `builtAt`, with real links. Explorer
 * replaces it at once with the live results (today's date, the visitor's ZIP code and
 * filters). Without this, the home page's HTML had no listings in it at all: search
 * engines and visitors without JavaScript got a loading skeleton.
 *
 * A shared search link (/?zip=…) gets the same HTML, so there the page's script marks
 * the wrapper and the skeleton shows instead: never results that don't match the link.
 */
export function ExplorerStatic({ builtAt }: { builtAt: Date }) {
  // Exactly what Explorer shows with no filters set, so taking over changes nothing.
  const listings = applyFilters(getEvents(), DEFAULT_FILTERS, null, builtAt).map((r) => r.event);
  const groups = groupByDay(listings.slice(0, site.pageSize), (e) => e, builtAt, site.timeZone);
  const totals = new Map(groupByDay(listings, (e) => e, builtAt, site.timeZone).map((g) => [g.key, g.items.length]));

  return (
    <div>
      <ExplorerControlsSkeleton />
      <div className="pt-5 md:pt-6">
        <div className="hidden group-data-[search]/results:block">
          <ResultsSkeleton />
        </div>
        <section aria-labelledby="results-heading" className="group-data-[search]/results:hidden">
          <h2 id="results-heading" className="scroll-mt-24 text-sm text-muted">
            <span className="font-semibold text-ink">{listings.length} opportunities</span> ·{" "}
            <Link href="/opportunities" className={textLink}>
              See them all on one page
            </Link>
          </h2>
          {groups.map((group) => (
            <DaySection key={group.key} group={group} total={totals.get(group.key) ?? group.items.length}>
              {group.items.map((event) => (
                <li key={event.id} className="flex">
                  <EventCard event={event} distance={null} href={`/events/${event.id}`} now={builtAt} underDay headingLevel={4} />
                </li>
              ))}
            </DaySection>
          ))}
        </section>
      </div>
    </div>
  );
}
