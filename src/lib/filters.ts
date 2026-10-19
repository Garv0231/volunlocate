import { site } from "@/config/site";
import { isAgeEligible } from "@/lib/age";
import { isCategoryId, type CategoryId } from "@/lib/categories";
import { distanceMiles, normalizeZip, type LatLng } from "@/lib/geo";
import { addDays, dateKey, weekday } from "@/lib/time";
import type { VolunteerEvent } from "@/lib/types";

export const RADIUS_OPTIONS = [5, 10, 15, 25, 50] as const;
export const WHEN_OPTIONS = [
  { id: "any", label: "Any date" },
  { id: "weekend", label: "This weekend" },
  { id: "week", label: "Next 7 days" },
  { id: "month", label: "Next 30 days" },
] as const;
export const AGE_OPTIONS = [12, 13, 14, 15, 16, 17, 18] as const;

export type When = (typeof WHEN_OPTIONS)[number]["id"];
export type SortOrder = "soonest" | "nearest";

export interface Filters {
  zip: string | null;
  /** null means any distance. */
  radius: number | null;
  when: When;
  categories: CategoryId[];
  /** The student's age; null shows every event. */
  age: number | null;
  query: string;
  sort: SortOrder;
}

export const DEFAULT_FILTERS: Filters = {
  zip: null,
  radius: site.defaultRadiusMiles,
  when: "any",
  categories: [],
  age: null,
  query: "",
  sort: "soonest",
};

export interface EventResult {
  event: VolunteerEvent;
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
  const categories = (params.get("cat") ?? "").split(",").filter(isCategoryId);
  const age = AGE_OPTIONS.find((a) => String(a) === params.get("age")) ?? null;
  return {
    zip: normalizeZip(params.get("zip") ?? ""),
    radius,
    when,
    categories,
    age,
    query: (params.get("q") ?? "").slice(0, 100),
    sort: params.get("sort") === "nearest" ? "nearest" : "soonest",
  };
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
  if (f.categories.length) params.set("cat", f.categories.join(","));
  if (f.age !== null) params.set("age", String(f.age));
  if (f.query.trim()) params.set("q", f.query);
  if (f.sort !== "soonest") params.set("sort", f.sort);
  return params.toString();
}

export type FilterPatch = Partial<Filters> | ((current: Filters) => Partial<Filters>);

/**
 * Applies a patch to the filters in `search` (the current URL query) and returns
 * the new query string. Patches are always applied to the latest URL rather than
 * to filters captured at render time, so rapid successive updates don't overwrite
 * each other.
 */
export function patchQuery(search: string, patch: FilterPatch): string {
  const current = parseFilters(new URLSearchParams(search));
  return filtersToQuery({ ...current, ...(typeof patch === "function" ? patch(current) : patch) });
}

export function toggleCategory(categories: CategoryId[], id: CategoryId): CategoryId[] {
  return categories.includes(id) ? categories.filter((c) => c !== id) : [...categories, id];
}

export function activeFilterCount(f: Filters): number {
  return (
    (f.when !== "any" ? 1 : 0) +
    f.categories.length +
    (f.age !== null ? 1 : 0) +
    (f.query.trim() ? 1 : 0) +
    (f.zip && f.radius !== DEFAULT_FILTERS.radius ? 1 : 0)
  );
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

export function eventDistance(event: VolunteerEvent, origin: LatLng | null): number | null {
  if (!origin || event.lat === null || event.lng === null) return null;
  return distanceMiles(origin, { lat: event.lat, lng: event.lng });
}

function matchesQuery(event: VolunteerEvent, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [event.title, event.organizer, event.summary, event.city, ...event.tags].some((text) =>
    text.toLowerCase().includes(q),
  );
}

export function applyFilters(
  events: VolunteerEvent[],
  filters: Filters,
  origin: LatLng | null,
  now: Date,
): EventResult[] {
  const todayKey = dateKey(now, site.timeZone);
  const range = dateRange(filters.when, todayKey);

  const results: EventResult[] = [];
  for (const event of events) {
    const ends = new Date(event.endsAt ?? event.startsAt);
    if (ends <= now) continue;
    if (range) {
      const key = dateKey(new Date(event.startsAt), site.timeZone);
      if (key < range[0] || key > range[1]) continue;
    }
    if (filters.categories.length && !filters.categories.includes(event.category)) continue;
    if (filters.age !== null && !isAgeEligible(event, filters.age)) continue;
    if (!matchesQuery(event, filters.query)) continue;

    const distance = eventDistance(event, origin);
    // With a radius set, events without a known location can't be shown as "nearby".
    if (origin && filters.radius !== null && (distance === null || distance > filters.radius)) continue;
    results.push({ event, distance });
  }

  const byStart = (a: EventResult, b: EventResult) =>
    a.event.startsAt.localeCompare(b.event.startsAt);
  const byDistance = (a: EventResult, b: EventResult) =>
    (a.distance ?? Infinity) - (b.distance ?? Infinity);

  return results.sort((a, b) =>
    filters.sort === "nearest" && origin
      ? byDistance(a, b) || byStart(a, b)
      : byStart(a, b) || byDistance(a, b),
  );
}
