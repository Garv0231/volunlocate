"use client";

import { Repeat, SearchX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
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
import { groupByDay, type DayGroup } from "@/lib/day-groups";
import { isCurrent } from "@/lib/opportunities";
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
  // The first results take over from the same prerendered cards (ExplorerStatic), so they
  // don't animate in; later ones, after a filter or page change, do.
  const firstResults = useRef(true);
  useEffect(() => {
    if (results) firstResults.current = false;
  }, [results]);
  // Filters run over the whole catalog; only the matching results are paged.
  const page = results ? paginate(results, filters.page, site.pageSize) : null;
  // In date order (anything but "Nearest first" with a ZIP code), results sit under
  // day headings. Each heading counts that day's results across every page.
  const byDay = !(filters.sort === "nearest" && origin);
  const dayCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (now && results && byDay) {
      for (const g of groupByDay(results, (r) => r.event, now, site.timeZone)) counts.set(g.key, g.items.length);
    }
    return counts;
  }, [now, results, byDay]);
  // The proof line under the search bar: what's listed right now, from how many organizations.
  const coverage = useMemo(() => {
    if (!now) return null;
    const current = getEvents().filter((e) => isCurrent(e, now));
    return { listings: current.length, organizations: new Set(current.map((e) => e.organizer)).size };
  }, [now]);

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
      {/* Search: ZIP code and keyword share one bar. Below it, the filters: pills in a
          toolbar from tablet width; on phones a "Filters" button opens the sheet, beside
          the scrolling row of categories. */}
      <div className="lg:max-w-[46rem]">
        <ZipSearch
          key={filters.zip}
          zip={filters.zip}
          onChange={(zip) => updateFilters({ zip })}
          keyword={<KeywordSearch query={filters.query} onCommit={(query) => updateFilters({ query })} bare />}
        />
        {filters.zip && !origin && (
          <p className="-mt-1 mb-1 px-1 text-sm text-warn">
            We couldn&apos;t find ZIP {filters.zip}, so distances aren&apos;t shown.
          </p>
        )}
        {coverage && (
          <p className="mt-1 px-1 text-xs leading-relaxed text-subtle">
            <span aria-hidden className="mr-2 inline-block size-1.5 rounded-full bg-success align-middle shadow-[0_0_0_4px_rgb(74_222_128/0.12)]" />
            <span className="font-mono">
              {coverage.listings} opportunities · {coverage.organizations} local organizations · checked daily against
              official websites
            </span>{" "}
            <Link href="/about" className="ml-1 font-medium whitespace-nowrap text-brand-strong underline-offset-4 hover:underline">
              How we check
            </Link>
          </p>
        )}
      </div>

      <div className="mt-6 border-y border-line py-3 md:mt-8">
        {/* From tablet width the filters stay on the page; phones use the sheet. */}
        <FilterSelects
          filters={filters}
          hasLocation={origin !== null}
          radiusChoices={radiusChoices}
          today={today}
          onChange={updateFilters}
          zipHintId={filters.zip ? undefined : ZIP_HINT_ID}
          variant="pill"
          className="mb-3 hidden flex-wrap items-center gap-2 md:flex [&>*:last-child]:ml-auto"
        />
        <div className="flex items-center gap-2">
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
          <CategoryChips
            facets={facets}
            hours={hoursFacet}
            onChange={updateFilters}
            className="-mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pr-4 sm:-mr-6 sm:pr-6 md:mr-0 md:flex-wrap md:overflow-visible md:pr-0"
          />
        </div>
        <ActiveFilters filters={filters} onChange={updateFilters} onReset={resetFilters} className="mt-3" />
      </div>

      <section aria-labelledby="results-heading" className="pt-5 md:pt-6">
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
                {byDay ? (
                  groupByDay(page.items, (r) => r.event, now, site.timeZone).map((group) => (
                    <DaySection key={group.key} group={group} total={dayCounts.get(group.key) ?? group.items.length}>
                      {group.items.map(({ event, distance }, i) => (
                        <Reveal as="li" when="always" instant={firstResults} index={(i % 3) + Math.floor(i / 3)} key={event.id} className="flex">
                          <EventCard event={event} distance={distance} href={detailHref(event.id)} now={now} underDay headingLevel={4} />
                        </Reveal>
                      ))}
                    </DaySection>
                  ))
                ) : (
                  <ul className={`mt-5 ${RESULT_GRID}`}>
                    {page.items.map(({ event, distance }, i) => (
                      <Reveal as="li" when="always" instant={firstResults} index={(i % 3) + Math.floor(i / 3)} key={event.id} className="flex">
                        <EventCard event={event} distance={distance} href={detailHref(event.id)} now={now} />
                      </Reveal>
                    ))}
                  </ul>
                )}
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

const RESULT_GRID = "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3";

/**
 * One day of results under its heading, with a large date marker in the margin
 * from tablet width; ongoing roles get their own section at the end. `total` is
 * the day's count across every page, so a day split by paging still reads right.
 */
export function DaySection<T>({
  group,
  total,
  children,
}: {
  group: DayGroup<T>;
  total: number;
  children: React.ReactNode;
}) {
  const id = `day-${group.key}`;
  const count = `${total} ${total === 1 ? "opportunity" : "opportunities"}`;
  return (
    <section aria-labelledby={id} className="mt-8 grid gap-x-6 first-of-type:mt-6 md:grid-cols-[4.5rem_minmax(0,1fr)]">
      <div aria-hidden className="sticky top-24 hidden self-start md:block">
        {group.kind === "day" ? (
          <>
            <p className="label-mono text-brand-strong">{group.heading.weekday}</p>
            <p className="font-display mt-1 text-[2.75rem] leading-none tabular-nums">{group.heading.day}</p>
            <p className="label-mono mt-1.5 text-subtle">{group.heading.month}</p>
          </>
        ) : (
          <span className="grid size-12 place-items-center rounded-2xl bg-raised text-muted shadow-[inset_0_0_0_1px_var(--line)]">
            <Repeat className="size-5" />
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3 sm:mb-5">
          <h3 id={id} className="font-display text-xl text-ink sm:text-[1.375rem]">
            {group.kind === "day" ? group.heading.title : "Ongoing roles"}
            {group.kind === "day" && !/\d/.test(group.heading.title) && (
              <span className="ml-2 font-sans text-base font-normal tracking-normal text-subtle">
                {group.heading.month} {group.heading.day}
              </span>
            )}
          </h3>
          <p className="text-sm text-subtle">
            {group.kind === "ongoing" ? `Not tied to a date · ${count}` : count}
          </p>
        </div>
        <ul className={RESULT_GRID}>{children}</ul>
      </div>
    </section>
  );
}
