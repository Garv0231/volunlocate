"use client";

import { SearchX } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { EventCard } from "@/components/event-card";
import { FilterBar } from "@/components/filter-bar";
import { ResultsSkeleton } from "@/components/skeletons";
import { ZipSearch } from "@/components/zip-search";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import {
  DEFAULT_FILTERS,
  applyFilters,
  filtersToQuery,
  parseFilters,
  type Filters,
} from "@/lib/filters";
import { lookupZip } from "@/lib/zip";

export function Explorer() {
  const searchParams = useSearchParams();
  const now = useNow();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const origin = useMemo(() => (filters.zip ? lookupZip(filters.zip) : null), [filters.zip]);
  const results = useMemo(
    () => (now ? applyFilters(getEvents(now), filters, origin, now) : null),
    [now, filters, origin],
  );

  // Filters live in the URL so searches can be shared and survive reloads.
  // replaceState updates useSearchParams without a server round trip.
  function setFilters(next: Filters) {
    const query = filtersToQuery(next);
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  const query = filtersToQuery(filters);
  const detailHref = (id: string) => `/events/${id}${query ? `?${query}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="max-w-xl">
        <ZipSearch key={filters.zip} zip={filters.zip} onChange={(zip) => setFilters({ ...filters, zip })} />
        {filters.zip && !origin && (
          <p className="text-sm text-warn">
            We couldn&apos;t find ZIP {filters.zip}, so distances aren&apos;t shown.
          </p>
        )}
      </div>

      <FilterBar
        filters={filters}
        hasLocation={origin !== null}
        onChange={(patch) => setFilters({ ...filters, ...patch })}
        onReset={() => setFilters({ ...DEFAULT_FILTERS, zip: filters.zip })}
      />

      <section aria-labelledby="results-heading" aria-live="polite" className="pt-4">
        {results === null ? (
          <ResultsSkeleton />
        ) : (
          <>
            <h2 id="results-heading" className="text-sm text-muted">
              <span className="font-semibold text-ink">
                {results.length} {results.length === 1 ? "opportunity" : "opportunities"}
              </span>
              {origin && filters.radius !== null
                ? ` within ${filters.radius} mi of ${filters.zip}`
                : origin
                  ? ` near ${filters.zip}`
                  : " coming up · add your ZIP code to see distances"}
            </h2>

            {results.length > 0 ? (
              <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {results.map(({ event, distance }) => (
                  <li key={event.id} className="flex">
                    <EventCard event={event} distance={distance} href={detailHref(event.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
                <SearchX aria-hidden className="size-8 text-muted" />
                <p className="mt-3 font-medium text-ink">No opportunities match these filters</p>
                <p className="mt-1 text-sm text-muted">Try a wider distance or fewer filters.</p>
                <div className="mt-5 flex gap-2">
                  {origin && filters.radius !== null && (
                    <button
                      type="button"
                      onClick={() => setFilters({ ...filters, radius: null })}
                      className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-muted"
                    >
                      Show any distance
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFilters({ ...DEFAULT_FILTERS, zip: filters.zip })}
                    className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-on-brand hover:bg-brand-strong"
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
