import { site } from "@/config/site";
import { isAgeEligible } from "@/lib/age";
import { isCategoryId, type CategoryId } from "@/lib/categories";
import { distanceMiles, normalizeZip, type LatLng } from "@/lib/geo";
import { compareByDate, eventEnd, isCurrent } from "@/lib/opportunities";
import { addDays, dateKey, weekday } from "@/lib/time";
import type { DatedOpportunity, Opportunity } from "@/lib/types";

export const RADIUS_OPTIONS = [5, 10, 15, 25, 50] as const;
export const WHEN_OPTIONS = [
  { id: "any", label: "Any date" },
  { id: "weekend", label: "This weekend" },
  { id: "week", label: "Next 7 days" },
  { id: "month", label: "Next 30 days" },
] as const;
export const AGE_OPTIONS = [12, 13, 14, 15, 16, 17, 18] as const;
export const TYPE_OPTIONS = [
  { id: "all", label: "All types" },
  { id: "event", label: "Dated events" },
  { id: "ongoing", label: "Ongoing roles" },
] as const;

export type When = (typeof WHEN_OPTIONS)[number]["id"];
export type OpportunityType = (typeof TYPE_OPTIONS)[number]["id"];
export type SortOrder = "soonest" | "nearest";

export interface Filters {
  zip: string | null;
  /** null means any distance. */
  radius: number | null;
  /** Date filters apply to dated events; ongoing roles have no date to match. */
  when: When;
  type: OpportunityType;
  categories: CategoryId[];
  /** The student's age; null shows every event. */
  age: number | null;
  query: string;
  sort: SortOrder;
  /** 1-based results page. Any other filter change returns to page 1. */
  page: number;
}

export const DEFAULT_FILTERS: Filters = {
  zip: null,
  radius: site.defaultRadiusMiles,
  when: "any",
  type: "all",
  categories: [],
  age: null,
  query: "",
  sort: "soonest",
  page: 1,
};

export interface EventResult {
  event: Opportunity;
  distance: number | null;
}

interface ParamsLike {
  get(name: string): string | null;
}

export function parseFilters(params: ParamsLike): Filters {
  const radiusParam = params.get("radius");
  const radius =
    radiusParam === "any"
      ? null
      : RADIUS_OPTIONS.find((r) => String(r) === radiusParam) ?? DEFAULT_FILTERS.radius;
  const when = WHEN_OPTIONS.find((w) => w.id === params.get("when"))?.id ?? "any";
  const type = TYPE_OPTIONS.find((t) => t.id === params.get("type"))?.id ?? "all";
  const categories = (params.get("cat") ?? "").split(",").filter(isCategoryId);
  const age = AGE_OPTIONS.find((a) => String(a) === params.get("age")) ?? null;
  return {
    zip: normalizeZip(params.get("zip") ?? ""),
    radius,
    when,
    type,
    categories,
    age,
    query: (params.get("q") ?? "").slice(0, 100),
    sort: params.get("sort") === "nearest" ? "nearest" : "soonest",
    page: parsePage(params.get("page")),
  };
}

function parsePage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 999 ? page : 1;
}

/**
 * Serializes filters to a query string, leaving out defaults to keep URLs short.
 * The keyword is kept as typed (spaces included); it is trimmed only when matching.
 */
export function filtersToQuery(f: Filters): string {
  const params = new URLSearchParams();
  if (f.zip) params.set("zip", f.zip);
  if (f.radius !== DEFAULT_FILTERS.radius) params.set("radius", f.radius === null ? "any" : String(f.radius));
  if (f.when !== "any") params.set("when", f.when);
  if (f.type !== "all") params.set("type", f.type);
  if (f.categories.length) params.set("cat", f.categories.join(","));
  if (f.age !== null) params.set("age", String(f.age));
  if (f.query.trim()) params.set("q", f.query);
  if (f.sort !== "soonest") params.set("sort", f.sort);
  if (f.page !== 1) params.set("page", String(f.page));
  return params.toString();
}

export type FilterPatch = Partial<Filters> | ((current: Filters) => Partial<Filters>);

/**
 * Applies a patch to the filters in `search` (the current URL query) and returns
 * the new query string. Patches are always applied to the latest URL rather than
 * to filters captured at render time, so rapid successive updates don't overwrite
 * each other. A patch that doesn't set `page` returns to page 1, since the
 * matching results changed.
 */
export function patchQuery(search: string, patch: FilterPatch): string {
  const current = parseFilters(new URLSearchParams(search));
  const changes = typeof patch === "function" ? patch(current) : patch;
  return filtersToQuery({ ...current, page: 1, ...changes });
}

export function toggleCategory(categories: CategoryId[], id: CategoryId): CategoryId[] {
  return categories.includes(id) ? categories.filter((c) => c !== id) : [...categories, id];
}

export function activeFilterCount(f: Filters): number {
  return (
    (f.when !== "any" ? 1 : 0) +
    (f.type !== "all" ? 1 : 0) +
    f.categories.length +
    (f.age !== null ? 1 : 0) +
    (f.query.trim() ? 1 : 0) +
    (f.zip && f.radius !== DEFAULT_FILTERS.radius ? 1 : 0)
  );
}

/** Whether a single-choice filter differs from its default, so its control can show it's in use. */
export function isFilterSet(f: Filters, key: "radius" | "when" | "type" | "age" | "sort"): boolean {
  return f[key] !== DEFAULT_FILTERS[key];
}

/** Inclusive date-key range for a "when" filter, or null for any date. */
function dateRange(when: When, todayKey: string): [string, string] | null {
  switch (when) {
    case "week":
      return [todayKey, addDays(todayKey, 6)];
    case "month":
      return [todayKey, addDays(todayKey, 29)];
    case "weekend": {
      const day = weekday(todayKey);
      if (day === 0) return [todayKey, todayKey];
      const saturday = addDays(todayKey, 6 - day);
      return [saturday, addDays(saturday, 1)];
    }
    default:
      return null;
  }
}

/** Whether a dated event overlaps the date range, so multi-day events still in progress match. */
function overlaps(event: DatedOpportunity, [from, to]: [string, string]): boolean {
  const startKey = dateKey(new Date(event.startsAt), site.timeZone);
  const endKey = dateKey(eventEnd(event), site.timeZone);
  return startKey <= to && endKey >= from;
}

export function eventDistance(event: Opportunity, origin: LatLng | null): number | null {
  if (!origin || event.lat === null || event.lng === null) return null;
  return distanceMiles(origin, { lat: event.lat, lng: event.lng });
}

function matchesQuery(event: Opportunity, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const schedule = event.kind === "ongoing" ? [event.schedule] : [];
  return [event.title, event.organizer, event.summary, event.city, ...event.tags, ...schedule].some(
    (text) => text.toLowerCase().includes(q),
  );
}

export function applyFilters(
  events: Opportunity[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): EventResult[] {
  // "Ongoing roles" ignores the date filter, since those roles have no date.
  const range = filters.type === "ongoing" ? null : dateRange(filters.when, dateKey(now, site.timeZone));

  const results: EventResult[] = [];
  for (const event of events) {
    if (!isCurrent(event, now)) continue;
    if (filters.type !== "all" && event.kind !== filters.type) continue;
    if (range && (event.kind === "ongoing" || !overlaps(event, range))) continue;
    if (filters.categories.length && !filters.categories.includes(event.category)) continue;
    if (filters.age !== null && !isAgeEligible(event, filters.age)) continue;
    if (!matchesQuery(event, filters.query)) continue;

    const distance = eventDistance(event, origin);
    // With a radius set, listings without a known location can't be shown as
    // "nearby" — except multi-site programs, which run across the region.
    if (origin && filters.radius !== null && event.locationPrecision !== "multiple") {
      if (distance === null || distance > filters.radius) continue;
    }
    results.push({ event, distance });
  }

  const byDate = (a: EventResult, b: EventResult) => compareByDate(a.event, b.event);
  const byDistance = (a: EventResult, b: EventResult) =>
    (a.distance ?? Infinity) - (b.distance ?? Infinity);
  const byTitle = (a: EventResult, b: EventResult) => a.event.title.localeCompare(b.event.title);

  return results.sort((a, b) =>
    filters.sort === "nearest" && origin
      ? byDistance(a, b) || byDate(a, b) || byTitle(a, b)
      : byDate(a, b) || byDistance(a, b) || byTitle(a, b),
  );
}

/** How many ongoing roles would match if a date filter weren't hiding them. */
export function ongoingHiddenByDate(
  events: Opportunity[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): number {
  if (filters.when === "any" || filters.type !== "all") return 0;
  return applyFilters(events, { ...filters, when: "any", type: "ongoing" }, origin, now).length;
}
