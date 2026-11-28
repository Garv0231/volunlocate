"use client";

import { SearchX } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { EmptyState } from "@/components/empty-state";
import { EventCard } from "@/components/event-card";
import { Reveal } from "@/components/reveal";
import { ActiveFilters, CategoryChips, FilterSelects } from "@/components/filter-bar";
import { FilterSheet } from "@/components/filter-sheet";
import { KeywordSearch } from "@/components/keyword-search";
import { Pagination } from "@/components/pagination";
import { ResultsSkeleton } from "@/components/skeletons";
import { button, size, textLink } from "@/components/ui";
import { ZIP_HINT_ID, ZipSearch } from "@/components/zip-search";
import { site } from "@/config/site";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import {
  DEFAULT_FILTERS,
  activeFilters,
  applyFilters,
  categoryFacets,
  filtersToQuery,
  ongoingHiddenByDate,
  parseFilters,
  unannouncedHiddenByRadius,
  patchQuery,
  radiusChoices as distanceChoices,
  type FilterPatch,
} from "@/lib/filters";
import { paginate } from "@/lib/pagination";
import { dateKey } from "@/lib/time";
import { lookupZip } from "@/lib/zip";

export function Explorer() {
  const searchParams = useSearchParams();
  const now = useNow();
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const origin = useMemo(() => (filters.zip ? lookupZip(filters.zip) : null), [filters.zip]);
  const results = useMemo(
    () => (now ? applyFilters(getEvents(), filters, origin, now) : null),
    [now, filters, origin],
  );
  const facets = useMemo(
    () => (now ? categoryFacets(getEvents(), filters, origin, now) : null),
    [now, filters, origin],
  );
  // The "Service hours" toggle's count, filtered like everything else.
  const hoursFacet = useMemo(
    () => (now ? { selected: filters.hours, count: applyFilters(getEvents(), { ...filters, hours: true }, origin, now).length } : null),
    [now, filters, origin],
  );
  const hiddenOngoing = useMemo(
    () => (now ? ongoingHiddenByDate(getEvents(), filters, origin, now) : 0),
    [now, filters, origin],
  );
  // Distances worth offering for this ZIP code, given every other filter.
  const radiusChoices = useMemo(
    () => (now && origin ? distanceChoices(getEvents(), filters, origin, now) : null),
    [now, filters, origin],
  );
  const today = now ? dateKey(now, site.timeZone) : null;
  const hiddenUnannounced = useMemo(
    () => (now ? unannouncedHiddenByRadius(getEvents(), filters, origin, now) : 0),
    [now, filters, origin],
  );
  // Filters run over the whole catalog; only the matching results are paged.
  const page = results ? paginate(results, filters.page, site.pageSize) : null;

  // Filters live in the URL so searches can be shared and survive reloads.
  // replaceState updates useSearchParams without a server round trip. Patches
  // apply to the live URL, not this render's filters, so quick successive
  // changes all stick.
  function updateFilters(patch: FilterPatch) {
    const query = patchQuery(window.location.search, patch);
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  const resetFilters = () => updateFilters((current) => ({ ...DEFAULT_FILTERS, zip: current.zip }));
  // The sheet's "Clear all" leaves the ZIP code and keyword, which live outside it.
  const resetSheetFilters = () =>
    updateFilters((current) => ({ ...DEFAULT_FILTERS, zip: current.zip, query: current.query }));
  const sheetActiveCount = activeFilters(filters).filter((a) => a.key !== "query").length;

  // Page changes add a history entry so the back button returns to the previous page.
  function goToPage(pageNumber: number) {
    const query = patchQuery(window.location.search, { page: pageNumber });
    window.history.pushState(null, "", query ? `?${query}` : window.location.pathname);
    document.getElementById("results-heading")?.scrollIntoView({ block: "start" });
  }

  const query = filtersToQuery(filters);
  const detailHref = (id: string) => `/events/${id}${query ? `?${query}` : ""}`;

  return (
    <div>
      {/* The search panel: one slate surface holding the ZIP code, keyword, filters
          and categories, so the controls read as a single tool. ZIP code and keyword
          sit side by side from tablet width; on phones the keyword shares a row with
          the button that opens the filter sheet. */}
      <div className="panel p-3 sm:p-4 md:p-5">
        <div className="grid gap-x-3 gap-y-1 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <div>
            <ZipSearch key={filters.zip} zip={filters.zip} onChange={(zip) => updateFilters({ zip })} />
            {filters.zip && !origin && (
              <p className="-mt-1 mb-1 text-sm text-warn">
                We couldn&apos;t find ZIP {filters.zip}, so distances aren&apos;t shown.
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              {/* Matches the ZIP box's height from tablet width, where they share a row. */}
              <KeywordSearch
                query={filters.query}
                onCommit={(query) => updateFilters({ query })}
                className="h-12 md:h-[3.875rem] md:rounded-2xl"
              />
            </div>
            <FilterSheet
              filters={filters}
              hasLocation={origin !== null}
              facets={facets}
              radiusChoices={radiusChoices}
              today={today}
              resultCount={results?.length ?? null}
              activeCount={sheetActiveCount}
              onChange={updateFilters}
              onReset={resetSheetFilters}
              className="md:hidden"
            />
          </div>
        </div>

        {/* From tablet width the filters stay on the page; phones use the sheet. */}
        <FilterSelects
          filters={filters}
          hasLocation={origin !== null}
          radiusChoices={radiusChoices}
          today={today}
          onChange={updateFilters}
          zipHintId={filters.zip ? undefined : ZIP_HINT_ID}
          className="mt-2 hidden gap-2 md:flex md:flex-wrap lg:grid lg:grid-cols-5"
        />
        <CategoryChips
          facets={facets}
          hours={hoursFacet}
          onChange={updateFilters}
          className="-mx-3 mt-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-4 sm:px-4 md:mx-0 md:mt-4 md:flex-wrap md:overflow-visible md:px-0 md:pb-0"
        />
        <ActiveFilters filters={filters} onChange={updateFilters} onReset={resetFilters} className="mt-3" />
      </div>

      <section aria-labelledby="results-heading" className="mt-6 border-t border-line pt-5 md:mt-8 md:pt-6">
        {results === null || page === null || now === null ? (
          <ResultsSkeleton />
        ) : (
          <>
            {/* Only the count is announced to screen readers, not the whole list. */}
            <h2
              id="results-heading"
              aria-live="polite"
              aria-atomic="true"
              className="scroll-mt-24 text-sm text-muted"
            >
              <span className="font-semibold text-ink">
                {results.length} {results.length === 1 ? "opportunity" : "opportunities"}
              </span>
              {origin && filters.radius !== null
                ? ` within ${filters.radius} mi of ${filters.zip}`
                : origin
                  ? ` near ${filters.zip}`
                  : " · add your ZIP code to see distances"}
              {page.pageCount > 1 && ` · page ${page.page} of ${page.pageCount}`}
            </h2>
            {!origin && (
              <p className="mt-1 text-sm text-muted">
                Opportunities in and around {site.homeArea.name} are listed first. Add your ZIP code to sort by
                distance from you.
              </p>
            )}
            {origin && (
              <p className="mt-1 text-sm text-muted">
                Distances are straight-line from the center of ZIP {filters.zip}, so driving distances are usually
                longer. Each listing&apos;s page links to directions where its location is known.
              </p>
            )}
            {hiddenOngoing > 0 && (
              <p className="mt-1 text-sm text-muted">
                {hiddenOngoing} ongoing {hiddenOngoing === 1 ? "role isn't" : "roles aren't"} tied to a date, so
                the date filter hides {hiddenOngoing === 1 ? "it" : "them"}.{" "}
                <button
                  type="button"
                  onClick={() => updateFilters({ type: "ongoing", when: "any" })}
                  className={textLink}
                >
                  Show ongoing roles
                </button>
              </p>
            )}
            {hiddenUnannounced > 0 && (
              <p className="mt-1 text-sm text-muted">
                {hiddenUnannounced} more {hiddenUnannounced === 1 ? "event hasn't" : "events haven't"} announced a
                location yet, so {hiddenUnannounced === 1 ? "it isn't" : "they aren't"} counted as within {filters.radius}{" "}
                mi.{" "}
                <button type="button" onClick={() => updateFilters({ radius: null })} className={textLink}>
                  Show {hiddenUnannounced === 1 ? "it" : "them"}
                </button>
              </p>
            )}

            {results.length > 0 ? (
              <>
                <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
                  {page.items.map(({ event, distance }, i) => (
                    <Reveal as="li" when="always" index={(i % 3) + Math.floor(i / 3)} key={event.id} className="flex">
                      <EventCard event={event} distance={distance} href={detailHref(event.id)} now={now} />
                    </Reveal>
                  ))}
                </ul>
                <Pagination page={page} onPageChange={goToPage} />
              </>
            ) : (
              <EmptyState
                icon={<SearchX aria-hidden />}
                title="No opportunities match these filters"
                className="mt-5"
                actions={
                  <>
                    <button type="button" onClick={resetFilters} className={`${button.primary} ${size.md}`}>
                      Clear filters
                    </button>
                    {origin && filters.radius !== null && (
                      <button
                        type="button"
                        onClick={() => updateFilters({ radius: null })}
                        className={`${button.secondary} ${size.md}`}
                      >
                        Show any distance
                      </button>
                    )}
                  </>
                }
              >
                Try a wider distance or fewer filters.
              </EmptyState>
            )}
          </>
        )}
      </section>
    </div>
  );
}
