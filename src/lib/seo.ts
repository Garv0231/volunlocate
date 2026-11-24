import { site } from "@/config/site";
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
 * Pages worth indexing: the explorer and each listing that's still shown as of `at`
 * (events that haven't ended, roles that aren't stale). A listing's last-modified
 * date is when its details were last confirmed. The Saved page and the hour tracker
 * are personal tools that are empty for a crawler, so they're left out (and marked
 * noindex). Each ID appears once.
 */
export function sitemapEntries(catalog: readonly Opportunity[], origin: string | null, at: Date): SitemapEntry[] {
  if (!origin) return [];
  const seen = new Set<string>();
  const listed = catalog.filter((o) => isCurrent(o, at) && !seen.has(o.id) && seen.add(o.id));
  return [
    { url: `${origin}/` },
    ...listed.map((o) => {
      const modified = verifiedAt(o);
      return { url: `${origin}/events/${encodeURIComponent(o.id)}`, ...(modified ? { lastModified: modified } : {}) };
    }),
  ];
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

/**
 * Schema.org Event data for a dated event, or null when it can't be described
 * accurately. Search engines treat an Event's location as where to go, so it's only
 * given for an exact address or a named venue: approximate, unannounced and
 * multi-site listings get none. Fields a listing doesn't state (price, performer,
 * openings) are left out rather than guessed.
 */
export function eventJsonLd(o: Opportunity, url: string): JsonLd | null {
  if (o.kind !== "event") return null;
  if (o.locationPrecision !== "address" && o.locationPrecision !== "place") return null;
  if (o.lat === null || o.lng === null) return null;
  const start = new Date(o.startsAt);
  const end = o.endsAt ? new Date(o.endsAt) : null;
  // Without a confirmed time, only the date is stated.
  const startDate = o.timeConfirmed ? start.toISOString() : dateKey(start, o.timeZone);
  const endDate = end && o.timeConfirmed ? end.toISOString() : null;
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
    organizer: { "@type": "Organization", name: o.organizer },
    ...(o.image ? { image: [o.image.url] } : {}),
  };
}

/** Schema.org WebSite data for the home page, so search engines know the site's name. */
export function websiteJsonLd(origin: string): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: site.name,
    url: `${origin}/`,
    description: site.searchDescription,
    inLanguage: "en-US",
  };
}

/** JSON-LD for a <script> tag, with "<" escaped so listing text can't close the tag. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
