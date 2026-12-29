import { site } from "@/config/site";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import { EVENT_MARKUP_EXCLUSIONS, ORGANIZER_WEBSITES } from "@/data/structured-data";
import { isCurrent } from "@/lib/opportunities";
import { dateKey, formatDate, formatLongDate } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// What search engines are told about the site: the sitemap, each listing's search
// description, and its structured data. Everything comes from the listing's own
// fields; anything a listing doesn't state is left out, never filled in.

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
}

/**
 * `process.env.BUILD_TIME` as a Date; "now" only as a fallback outside a build (tests,
 * scripts). The variable is read by its literal name so next.config.ts's `env` can
 * inline it: reading it from the whole `process.env` object would find nothing on a
 * prerendered page and fall back to the clock, which prerendering forbids.
 */
export function buildTime(env: Record<string, string | undefined> = { BUILD_TIME: process.env.BUILD_TIME }): Date {
  const stamp = env.BUILD_TIME ? new Date(env.BUILD_TIME) : null;
  return stamp && !Number.isNaN(stamp.getTime()) ? stamp : new Date();
}

/** When a listing's details were last confirmed, as a Date ("YYYY-MM-DD" means noon UTC that day). */
function verifiedAt(o: Opportunity): Date | null {
  if (!o.lastVerifiedAt) return null;
  const d = new Date(o.lastVerifiedAt.length === 10 ? `${o.lastVerifiedAt}T12:00:00Z` : o.lastVerifiedAt);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * The listing search engines should index for `o`: itself, unless it's a later date of
 * the same event (same title, organizer and place). Those pages differ only by date, so
 * the next date stands for the series; when it has passed, the one after takes over.
 */
export function canonicalListing(o: Opportunity, catalog: readonly Opportunity[], at: Date): Opportunity {
  if (o.kind !== "event" || !isCurrent(o, at)) return o;
  return catalog.reduce<Opportunity>(
    (first, other) =>
      other.kind === "event" &&
      first.kind === "event" &&
      other.startsAt < first.startsAt &&
      other.title === o.title &&
      other.organizer === o.organizer &&
      other.venueName === o.venueName &&
      other.city === o.city &&
      !other.isCancelled &&
      isCurrent(other, at)
        ? other
        : first,
    o,
  );
}

/**
 * The last time every listing page's main content changed: since this day the page's text
 * is in its HTML instead of being filled in by the browser. Move it only for a change of
 * that size, never on a routine deploy: search engines ignore dates that aren't accurate.
 */
const LISTING_PAGES_CHANGED = new Date("2026-12-20T12:00:00Z");

/** The later of the dates that exist, leaving out any after `at`. */
function latest(dates: readonly (Date | null)[], at: Date): Date | null {
  return dates.reduce<Date | null>((max, d) => (d && d <= at && (!max || d > max) ? d : max), null);
}

/**
 * Pages worth indexing: the explorer and each listing that's still shown as of `at`
 * (events that haven't ended, roles that aren't stale), except later dates of a
 * repeating event, which point to the next date (canonicalListing). A listing's last-modified
 * date is when its details were last confirmed, or when listing pages last changed if
 * that's later. The two pages that show the listings take the newest of those dates; the
 * About, Privacy and Terms pages have none. The Saved page and the hour tracker
 * are personal tools that are empty for a crawler, so they're left out (and marked
 * noindex). Each ID appears once.
 */
export function sitemapEntries(catalog: readonly Opportunity[], origin: string | null, at: Date): SitemapEntry[] {
  if (!origin) return [];
  const seen = new Set<string>();
  const listed = catalog.filter(
    (o) => isCurrent(o, at) && canonicalListing(o, catalog, at).id === o.id && !seen.has(o.id) && seen.add(o.id),
  );
  const entry = (path: string, modified: Date | null): SitemapEntry => ({
    url: `${origin}${path}`,
    ...(modified ? { lastModified: modified } : {}),
  });
  const newest = latest(listed.map(verifiedAt), at);
  return [
    entry("/", newest),
    entry("/about", null),
    entry("/opportunities", newest),
    entry("/privacy", null),
    entry("/terms", null),
    ...listed.map((o) => entry(`/events/${encodeURIComponent(o.id)}`, latest([verifiedAt(o), LISTING_PAGES_CHANGED], at))),
  ];
}

/**
 * The All opportunities page's contents: every listing the site shows, by category in
 * the site's category order, dated events first by start time, then ongoing roles by
 * title. Unlike the sitemap, it has every date of a repeating event. Categories with
 * nothing current are left out.
 */
export function directoryGroups(
  catalog: readonly Opportunity[],
  at: Date,
): { id: CategoryId; label: string; items: Opportunity[] }[] {
  const seen = new Set<string>();
  const listed = catalog.filter((o) => isCurrent(o, at) && !seen.has(o.id) && seen.add(o.id));
  const byWhen = (a: Opportunity, b: Opportunity) =>
    a.kind === "event" && b.kind === "event"
      ? a.startsAt.localeCompare(b.startsAt)
      : a.kind !== b.kind
        ? a.kind === "event" ? -1 : 1
        : a.title.localeCompare(b.title);
  return CATEGORIES.map((c) => ({ id: c.id, label: c.label, items: listed.filter((o) => o.category === c.id).sort(byWhen) })).filter(
    (g) => g.items.length > 0,
  );
}

/** Whether a listing's page should be in search results: only while the site still shows it. */
export function isIndexable(o: Opportunity, at: Date): boolean {
  return isCurrent(o, at);
}

/** Where a listing is, in words that match its location tier. */
function wherePhrase(o: Opportunity): string {
  switch (o.locationPrecision) {
    case "undisclosed":
      return `location shared after sign-up (${o.city.charAt(0).toLowerCase()}${o.city.slice(1)})`;
    case "area":
      return `${o.city} (approximate location)`;
    case "multiple":
      return o.city;
    default:
      return o.venueName && o.venueName !== o.city ? `${o.venueName}, ${o.city}` : o.city;
  }
}

/**
 * A listing's page title (the layout adds " | VolunLocate"). Dated events include
 * their date, so a series (the same workday every month) gets a distinct title per date.
 */
export function listingTitle(o: Opportunity): string {
  const when = o.kind === "event" ? `, ${formatDate(new Date(o.startsAt), o.timeZone)}` : "";
  return `${o.title}${when} · ${o.organizer}`;
}

/**
 * A listing's search description: when, where and who, then its summary. Only what
 * the listing states: no openings, and ages only via the summary's own wording.
 */
export function listingDescription(o: Opportunity): string {
  const when =
    o.kind === "event" ? formatLongDate(new Date(o.startsAt), o.timeZone) : "Ongoing volunteer role";
  const cancelled = o.isCancelled ? "Cancelled. " : "";
  // "Dunwoody Nature Center, Dunwoody · Dunwoody Nature Center" says the name twice.
  const who = o.venueName === o.organizer ? "" : ` · ${o.organizer}`;
  return `${cancelled}${when} · ${wherePhrase(o)}${who}. ${o.summary}`;
}

type JsonLd = Record<string, unknown>;

/** Why a listing gets no Event structured data despite qualifying otherwise, or null. */
export function eventMarkupExclusion(o: Opportunity): string | null {
  return EVENT_MARKUP_EXCLUSIONS.find((x) => x.organizer === o.organizer && x.title.test(o.title))?.reason ?? null;
}

/** The organizer's verified official website, or null when it isn't in the registry. */
export function organizerWebsite(organizer: string): string | null {
  return ORGANIZER_WEBSITES.find((w) => w.organizer === organizer)?.url ?? null;
}

/**
 * Schema.org Event data for a dated event, or null when it can't be described
 * accurately. Search engines treat an Event's location as where to go, so it's only
 * given for an exact address or a named venue: approximate, unannounced and
 * multi-site listings get none, and neither do listings in EVENT_MARKUP_EXCLUSIONS.
 * Fields a listing doesn't state are left out rather than guessed.
 *
 * `offers` and `performer` are deliberately never set, although Google recommends
 * both (Search Console reports them as missing). Google defines `offers` as "one for
 * each ticket type", with a `url` that must lead to "a landing page that clearly and
 * predominantly provides the opportunity to buy a ticket", and an `availability` of
 * InStock, SoldOut or PreOrder for those tickets. A volunteer sign-up isn't a ticket,
 * and we can rarely confirm openings. Google defines `performer` as "the participants
 * performing at the event, such as artists and comedians"; volunteer workdays have
 * none. Adding either would misdescribe the event, so the warnings stay.
 * https://developers.google.com/search/docs/appearance/structured-data/event
 */
export function eventJsonLd(o: Opportunity, url: string): JsonLd | null {
  if (o.kind !== "event") return null;
  if (eventMarkupExclusion(o)) return null;
  if (o.locationPrecision !== "address" && o.locationPrecision !== "place") return null;
  if (o.lat === null || o.lng === null) return null;
  const start = new Date(o.startsAt);
  const end = o.endsAt ? new Date(o.endsAt) : null;
  // Without a confirmed time, only the date is stated.
  const startDate = o.timeConfirmed ? start.toISOString() : dateKey(start, o.timeZone);
  const endDate = end && o.timeConfirmed ? end.toISOString() : null;
  const website = organizerWebsite(o.organizer);
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: o.title,
    description: o.summary,
    url,
    startDate,
    ...(endDate ? { endDate } : {}),
    eventStatus: o.isCancelled ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: o.venueName ?? o.city,
      address: o.address ?? {
        "@type": "PostalAddress",
        addressLocality: o.city,
        ...(o.zip ? { postalCode: o.zip } : {}),
        addressCountry: "US",
      },
      geo: { "@type": "GeoCoordinates", latitude: o.lat, longitude: o.lng },
    },
    organizer: { "@type": "Organization", name: o.organizer, ...(website ? { url: website } : {}) },
    ...(o.image ? { image: [o.image.url] } : {}),
  };
}

/**
 * Schema.org WebSite data for the home page, so search engines know the site's name.
 * Google reads `name` and then `alternateName` in order of preference; ending with the
 * lowercase host is its recommended fallback, so a hosting subdomain (volunlocate.vercel.app)
 * is never labeled with the host's own name ("Vercel").
 */
export function websiteJsonLd(origin: string): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    alternateName: [...new Set(["Volun Locate", new URL(origin).hostname.toLowerCase()])],
    url: `${origin}/`,
    description: site.searchDescription,
    inLanguage: "en-US",
  };
}

/** JSON-LD for a <script> tag, with "<" escaped so listing text can't close the tag. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
