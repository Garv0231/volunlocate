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
  ongoingHiddenByDate,
  parseFilters,
  patchQuery,
  type FilterPatch,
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
  const hiddenOngoing = useMemo(
    () => (now ? ongoingHiddenByDate(getEvents(now), filters, origin, now) : 0),
    [now, filters, origin],
  );

  // Filters live in the URL so searches can be shared and survive reloads.
  // replaceState updates useSearchParams without a server round trip. Patches
  // apply to the live URL, not this render's filters, so quick successive
  // changes all stick.
  function updateFilters(patch: FilterPatch) {
    const query = patchQuery(window.location.search, patch);
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  const resetFilters = () => updateFilters((current) => ({ ...DEFAULT_FILTERS, zip: current.zip }));

  const query = filtersToQuery(filters);
  const detailHref = (id: string) => `/events/${id}${query ? `?${query}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="max-w-xl">
        <ZipSearch key={filters.zip} zip={filters.zip} onChange={(zip) => updateFilters({ zip })} />
        {filters.zip && !origin && (
          <p className="text-sm text-warn">
            We couldn&apos;t find ZIP {filters.zip}, so distances aren&apos;t shown.
          </p>
        )}
      </div>

      <FilterBar
        filters={filters}
        hasLocation={origin !== null}
        onChange={updateFilters}
        onReset={resetFilters}
      />

      <section aria-labelledby="results-heading" className="pt-4">
        {results === null ? (
          <ResultsSkeleton />
        ) : (
          <>
            {/* Only the count is announced to screen readers, not the whole list. */}
            <h2 id="results-heading" aria-live="polite" aria-atomic="true" className="text-sm text-muted">
              <span className="font-semibold text-ink">
                {results.length} {results.length === 1 ? "opportunity" : "opportunities"}
              </span>
              {origin && filters.radius !== null
                ? ` within ${filters.radius} mi of ${filters.zip}`
                : origin
                  ? ` near ${filters.zip}`
                  : " coming up · add your ZIP code to see distances"}
            </h2>
            {hiddenOngoing > 0 && (
              <p className="mt-1 text-sm text-muted">
                {hiddenOngoing} ongoing {hiddenOngoing === 1 ? "role isn't" : "roles aren't"} tied to a date, so
                the date filter hides {hiddenOngoing === 1 ? "it" : "them"}.{" "}
                <button
                  type="button"
                  onClick={() => updateFilters({ type: "ongoing", when: "any" })}
                  className="font-medium text-brand hover:underline"
                >
                  Show ongoing roles
                </button>
              </p>
            )}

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
                      onClick={() => updateFilters({ radius: null })}
                      className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-muted"
                    >
                      Show any distance
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={resetFilters}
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
