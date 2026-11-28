import { site } from "@/config/site";
import { isAgeEligible } from "@/lib/age";
import { serviceHoursNote } from "@/data/service-hours";
import { CATEGORIES, isCategoryId, type CategoryId } from "@/lib/categories";
import { distanceMiles, normalizeZip, type LatLng } from "@/lib/geo";
import { compareByDate, eventEnd, isCurrent } from "@/lib/opportunities";
import { addDays, dateKey, weekday, zonedTime } from "@/lib/time";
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
  /**
   * A specific calendar date ("YYYY-MM-DD", Eastern Time like every listing), or
   * null. When set it replaces `when`: events on that day match, including
   * multi-day events that span it.
   */
  date: string | null;
  type: OpportunityType;
  categories: CategoryId[];
  /** The student's age; null shows every event. */
  age: number | null;
  /** Only listings whose organization says it documents service hours (src/data/service-hours.ts). */
  hours: boolean;
  query: string;
  sort: SortOrder;
  /** 1-based results page. Any other filter change returns to page 1. */
  page: number;
}

export const DEFAULT_FILTERS: Filters = {
  zip: null,
  radius: site.defaultRadiusMiles,
  when: "any",
  date: null,
  type: "all",
  categories: [],
  age: null,
  hours: false,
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

/** A real calendar date as "YYYY-MM-DD", or null. */
export function parseDateKey(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  // Rejects dates like 2026-02-30, which Date would roll into March.
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d ? value : null;
}

/** "Sat, Dec 5" for a date key, read as that calendar day (not shifted by time zones). */
export function formatDateKey(key: string): string {
  return zonedTime(key, "12:00", site.timeZone).toLocaleDateString("en-US", {
    timeZone: site.timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function parseFilters(params: ParamsLike): Filters {
  const radiusParam = params.get("radius");
  const radius =
    radiusParam === "any"
      ? null
      : RADIUS_OPTIONS.find((r) => String(r) === radiusParam) ?? DEFAULT_FILTERS.radius;
  const date = parseDateKey(params.get("date"));
  // A specific date replaces the date ranges, so only one of them is ever in effect.
  const when = date ? "any" : (WHEN_OPTIONS.find((w) => w.id === params.get("when"))?.id ?? "any");
  const type = TYPE_OPTIONS.find((t) => t.id === params.get("type"))?.id ?? "all";
  const categories = (params.get("cat") ?? "").split(",").filter(isCategoryId);
  const age = AGE_OPTIONS.find((a) => String(a) === params.get("age")) ?? null;
  return {
    zip: normalizeZip(params.get("zip") ?? ""),
    radius,
    when,
    date,
    type,
    categories,
    age,
    hours: params.get("hours") === "1",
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
  if (f.date) params.set("date", f.date);
  else if (f.when !== "any") params.set("when", f.when);
  if (f.type !== "all") params.set("type", f.type);
  if (f.categories.length) params.set("cat", f.categories.join(","));
  if (f.age !== null) params.set("age", String(f.age));
  if (f.hours) params.set("hours", "1");
  if (f.query.trim()) params.set("q", f.query);
  if (f.sort !== "soonest") params.set("sort", f.sort);
  if (f.page !== 1) params.set("page", String(f.page));
  return params.toString();
}

export type FilterPatch = Partial<Filters> | ((current: Filters) => Partial<Filters>);

/** Query parameters the filters own. Any other parameter in a URL is left alone. */
const FILTER_PARAMS = new Set(["zip", "radius", "when", "date", "type", "cat", "age", "q", "sort", "page"]);

/**
 * Applies a patch to the filters in `search` (the current URL query) and returns
 * the new query string. Patches are always applied to the latest URL rather than
 * to filters captured at render time, so rapid successive updates don't overwrite
 * each other. A patch that doesn't set `page` returns to page 1, since the
 * matching results changed. Parameters that aren't filters (such as a campaign
 * tag on a shared link) are kept, after the filters.
 */
export function patchQuery(search: string, patch: FilterPatch): string {
  const original = new URLSearchParams(search);
  const current = parseFilters(original);
  const changes = typeof patch === "function" ? patch(current) : patch;
  const next = new URLSearchParams(filtersToQuery({ ...current, page: 1, ...changes }));
  for (const [key, value] of original) {
    if (!FILTER_PARAMS.has(key)) next.append(key, value);
  }
  return next.toString();
}

export function toggleCategory(categories: CategoryId[], id: CategoryId): CategoryId[] {
  return categories.includes(id) ? categories.filter((c) => c !== id) : [...categories, id];
}

export function activeFilterCount(f: Filters): number {
  return (
    (f.when !== "any" || f.date ? 1 : 0) +
    (f.type !== "all" ? 1 : 0) +
    f.categories.length +
    (f.age !== null ? 1 : 0) +
    (f.hours ? 1 : 0) +
    (f.query.trim() ? 1 : 0) +
    (f.zip && f.radius !== DEFAULT_FILTERS.radius ? 1 : 0)
  );
}

export interface ActiveFilter {
  /** Stable key for rendering, e.g. "age" or "cat:animals". */
  key: string;
  /** Short label for a removable chip, e.g. "Ongoing roles". */
  label: string;
  /** Removes just this filter. */
  remove: FilterPatch;
}

/**
 * The filters a student has set, one entry per removable chip, matching
 * activeFilterCount. Sorting isn't a filter, and the ZIP code has its own field.
 */
export function activeFilters(f: Filters): ActiveFilter[] {
  const chips: ActiveFilter[] = [];
  if (f.query.trim()) chips.push({ key: "query", label: `“${f.query.trim()}”`, remove: { query: "" } });
  if (f.zip && f.radius !== DEFAULT_FILTERS.radius) {
    chips.push({
      key: "radius",
      label: f.radius === null ? "Any distance" : `Within ${f.radius} mi`,
      remove: { radius: DEFAULT_FILTERS.radius },
    });
  }
  if (f.type !== "all") {
    chips.push({ key: "type", label: TYPE_OPTIONS.find((t) => t.id === f.type)!.label, remove: { type: "all" } });
  }
  if (f.date) {
    chips.push({ key: "date", label: `On ${formatDateKey(f.date)}`, remove: { date: null } });
  } else if (f.when !== "any") {
    chips.push({ key: "when", label: WHEN_OPTIONS.find((w) => w.id === f.when)!.label, remove: { when: "any" } });
  }
  if (f.age !== null) chips.push({ key: "age", label: f.age === 18 ? "Age 18+" : `Age ${f.age}`, remove: { age: null } });
  if (f.hours) chips.push({ key: "hours", label: "Documents service hours", remove: { hours: false } });
  for (const id of f.categories) {
    chips.push({
      key: `cat:${id}`,
      label: CATEGORIES.find((c) => c.id === id)!.label,
      // Applied to the latest URL, so removing two categories quickly removes both.
      remove: (current) => ({ categories: current.categories.filter((c) => c !== id) }),
    });
  }
  return chips;
}

/** Whether a single-choice filter differs from its default, so its control can show it's in use. */
export function isFilterSet(f: Filters, key: "radius" | "when" | "type" | "age" | "sort"): boolean {
  return f[key] !== DEFAULT_FILTERS[key];
}

/** Inclusive date-key range for the date filters, or null for any date. A specific date wins. */
function dateRange(when: When, todayKey: string, date: string | null = null): [string, string] | null {
  if (date) return [date, date];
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
  const range = filters.type === "ongoing" ? null : dateRange(filters.when, dateKey(now, site.timeZone), filters.date);

  const results: EventResult[] = [];
  for (const event of events) {
    if (!isCurrent(event, now)) continue;
    if (filters.type !== "all" && event.kind !== filters.type) continue;
    if (range && (event.kind === "ongoing" || !overlaps(event, range))) continue;
    if (filters.categories.length && !filters.categories.includes(event.category)) continue;
    if (filters.age !== null && !isAgeEligible(event, filters.age)) continue;
    if (filters.hours && !serviceHoursNote(event)) continue;
    if (!matchesQuery(event, filters.query)) continue;

    const distance = eventDistance(event, origin);
    // With a radius set, listings without a known location can't be shown as
    // "nearby" — except multi-site programs, which run across the region. Events
    // whose site isn't announced yet are counted instead (unannouncedHiddenByRadius).
    if (origin && filters.radius !== null && event.locationPrecision !== "multiple") {
      if (distance === null || distance > filters.radius) continue;
    }
    results.push({ event, distance });
  }

  const byDate = (a: EventResult, b: EventResult) => compareByDate(a.event, b.event);
  // Without a ZIP code there's no distance to sort by, so listings near the home area
  // come first (each group still soonest first). Multi-site programs stay with the
  // nearby group; events whose site isn't announced go after it, as the radius
  // filter treats them when a ZIP code is entered.
  const outsideHome = (r: EventResult) => (!origin && isOutsideHomeArea(r.event) ? 1 : 0);
  const byDistance = (a: EventResult, b: EventResult) =>
    (a.distance ?? Infinity) - (b.distance ?? Infinity);
  const byTitle = (a: EventResult, b: EventResult) => a.event.title.localeCompare(b.event.title);

  return results.sort((a, b) =>
    filters.sort === "nearest" && origin
      ? byDistance(a, b) || byDate(a, b) || byTitle(a, b)
      : outsideHome(a) - outsideHome(b) || byDate(a, b) || byDistance(a, b) || byTitle(a, b),
  );
}

/**
 * Whether a listing goes after the home-area group: a map point farther than
 * site.homeArea.radiusMiles from its center, or a site that isn't announced yet.
 * Multi-site programs (no single point) are never outside.
 */
export function isOutsideHomeArea(event: Opportunity): boolean {
  if (event.locationPrecision === "undisclosed") return true;
  if (event.lat === null || event.lng === null) return false;
  return distanceMiles(site.homeArea.center, { lat: event.lat, lng: event.lng }) > site.homeArea.radiusMiles;
}

/**
 * Events whose site hasn't been announced that the distance filter leaves out:
 * they can't be shown as "within N miles", so the results say how many there are.
 */
export function unannouncedHiddenByRadius(
  events: Opportunity[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): number {
  if (!origin || filters.radius === null) return 0;
  return applyFilters(events, { ...filters, radius: null }, origin, now).filter(
    (r) => r.event.locationPrecision === "undisclosed",
  ).length;
}

/** How many ongoing roles would match if a date filter weren't hiding them. */
export function ongoingHiddenByDate(
  events: Opportunity[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): number {
  if ((filters.when === "any" && !filters.date) || filters.type !== "all") return 0;
  return applyFilters(events, { ...filters, when: "any", date: null, type: "ongoing" }, origin, now).length;
}

export interface RadiusChoice {
  /** Miles, or null for any distance. */
  radius: number | null;
  /** Results with this distance and every other current filter. */
  count: number;
}

/**
 * The distance choices worth offering for the student's ZIP code and other filters.
 * Each count runs the same filtering as the results with only the distance swapped,
 * so the selected distance never hides its own alternatives. Distances that would
 * show nothing are left out, except the one already selected (so the control can
 * still display it). "Any distance" is always offered, and is last.
 */
export function radiusChoices(
  events: Opportunity[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): RadiusChoice[] {
  const count = (radius: number | null) => applyFilters(events, { ...filters, radius }, origin, now).length;
  const ranges = RADIUS_OPTIONS.map((radius) => ({ radius: radius as number, count: count(radius) })).filter(
    (c) => c.count > 0 || c.radius === filters.radius,
  );
  return [...ranges, { radius: null, count: count(null) }];
}

export interface CategoryFacet {
  id: CategoryId;
  label: string;
  /** Results with only this category selected, under the other active filters. */
  count: number;
  selected: boolean;
  /**
   * Shown as a filter choice: the catalog has a current listing in this category,
   * or it's selected (for example from a shared link), so it can be removed.
   */
  visible: boolean;
}

/**
 * Category choices with counts. Each count runs the same filtering as the results
 * (current listings only, plus distance, type, date, age and keyword), so a count
 * always equals what selecting only that category would show. Categories with no
 * current listings at all are hidden unless selected; they stay valid in URLs.
 */
export function categoryFacets(
  events: Opportunity[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): CategoryFacet[] {
  const current = events.filter((e) => isCurrent(e, now));
  return CATEGORIES.map(({ id, label }) => {
    const selected = filters.categories.includes(id);
    return {
      id,
      label,
      count: applyFilters(current, { ...filters, categories: [id] }, origin, now).length,
      selected,
      visible: selected || current.some((e) => e.category === id),
    };
  });
}
