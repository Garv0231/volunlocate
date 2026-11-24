// Pages for the discovery tests, written to match the markup of the real sites
// (Trees Atlanta's calendar, schema.org Event data, Wix Events, and a Modern
// Events Calendar event page) with made-up events.

import type { FetchFailureKind, FetchOutcome } from "@/lib/source-check/fetcher";

export const ok = (url: string, text: string): FetchOutcome => ({ ok: true, url, finalUrl: url, status: 200, redirects: [], text });
export const failed = (url: string, kind: FetchFailureKind, message: string): FetchOutcome => ({ ok: false, url, kind, status: null, message, redirects: [] });

/** A getter that serves the given pages and records what was requested. */
export function pages(map: Record<string, string | FetchOutcome>) {
  const requested: string[] = [];
  return {
    requested,
    async get(url: string): Promise<FetchOutcome> {
      requested.push(url);
      const page = map[url];
      if (page === undefined) return failed(url, "http-error", "HTTP 404");
      return typeof page === "string" ? ok(url, page) : page;
    },
  };
}

export interface TreesCard {
  slug: string;
  title: string;
  when: string; // "Sat Nov 21"
  time: string; // "9am-12pm"
  area: string;
  category?: string;
}

export function treesAtlantaCalendar(cards: TreesCard[], nextPage?: number): string {
  const body = cards
    .map(
      (c) => `<div class="partial-post"> <a href="/get-involved/events/${c.slug}"> <div class="thumb-wrap"> <div class="thumbnail">
        <img class="lazyimage" src="https://e1.nmcdn.io/treesatl/wp-content/uploads/2026/10/${c.slug}.jpg/v:1-width:720-fit:contain/${c.slug}.webp?signature=abc123"/> </div> </div>
        <div class="text event"> <div class="cats"> <div class="circle ${c.category ?? "volunteer"}"></div> </div> <h3>${c.title}</h3>
        <div class="time-place"> ${c.when} <span>|</span> ${c.time} <span>|</span> ${c.area} </div>
        <p>Help sustain the urban forest &hellip;</p> <span class="more">Learn More</span> </div> </a> </div>`,
    )
    .join("\n");
  const more = nextPage ? `<a data-no-instant id="paginate" href="/get-involved/events?epage=${nextPage}&render=pagination" class="load-more btn gray">Load More</a>` : "";
  return `<html><head><title>Calendar of Events | Trees Atlanta</title></head><body><div class="block block_post_feed event_feed"><div id="feed"><div id="event-listing-target">${body}</div>${more}</div></div></body></html>`;
}

export function jsonLdPage(events: Record<string, unknown>[], next?: string): string {
  const graph = { "@context": "https://schema.org", "@graph": [{ "@type": "CollectionPage", name: "Events" }, ...events.map((e) => ({ "@type": "Event", ...e }))] };
  return `<html><head><title>Events</title>${next ? `<link rel="next" href="${next}">` : ""}<script type="application/ld+json">${JSON.stringify(graph)}</script></head><body><h1>Events</h1></body></html>`;
}

export function wixEventsPage(origin: string, events: Record<string, unknown>[]): string {
  const data = { appsWarmupData: { events: { widget: { events } } } };
  const links = events.map((e) => `<a href="${origin}/events/${String(e.slug)}">MORE INFO</a>`).join("");
  return `<html><head><title>Calendar of Events</title></head><body>${links}<script type="application/json" id="wix-warmup-data">${JSON.stringify(data)}</script></body></html>`;
}

export function wixEvent(slug: string, title: string, start: string, end: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: `id-${slug}`,
    slug,
    title,
    description: "A monthly event that gives high school students the opportunity for service hours.",
    scheduling: { config: { scheduleTbd: false, startDate: start, endDate: end, timeZoneId: "America/New_York" } },
    location: {
      name: "South Forsyth High School area",
      coordinates: { lat: 34.1483179, lng: -84.1711431 },
      address: "585 Peachtree Pkwy, Cumming, GA 30041, USA",
      fullAddress: { city: "Cumming", postalCode: "30041-6821", formattedAddress: "585 Peachtree Pkwy, Cumming, GA 30041, USA" },
      tbd: false,
    },
    registration: { type: 1, status: 3 },
    mainImage: { url: "https://static.wixstatic.com/media/0f9e47_abc~mv2.jpeg" },
    ...extra,
  };
}

/** An event's own page as Modern Events Calendar renders it. */
export function mecEventPage(options: { title: string; lines: string[]; calendarDates?: string }): string {
  return `<html><head><title>${options.title}</title><style>.mec-single-event-description p { color: #454545; }</style></head><body>
    <h1 class="mec-single-title">${options.title}</h1>
    <div class="mec-event-content"><div class="mec-single-event-description mec-events-content">
      ${options.lines.map((l) => `<p>${l}</p>`).join("\n")}
    </div></div>
    <div class="mec-event-export-module mec-frontbox"><a class="mec-events-gcal" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=x${options.calendarDates ? `&dates=${options.calendarDates}` : ""}">+ Add to Google Calendar</a></div>
    <div class="mec-single-event-location"><dd class="author fn org">Chattahoochee Nature Center</dd><dd class="location"><address class="mec-events-address"><span class="mec-address">9135 Willeo Rd</span></address></dd></div>
    <div class="mec-single-event-organizer"><dd class="mec-organizer">Volunteer Specialist</dd></div>
  </body></html>`;
}

/**
 * A Chattahoochee Riverkeeper event page as the site renders it (2026-11-24): the
 * description in a `tribe-events-single` block, then a "Details" sidebar whose
 * "Venue" box holds the organization's office address, which is not the site.
 */
export function riverkeeperEventPage(title: string, paragraphs: string[]): string {
  return `<html><head><title>${title} - Chattahoochee Riverkeeper</title><style>.tribe-events-single { margin: 0; }</style></head><body>
    <nav>Waterfest About Our Team Donate Now</nav>
    <h1 class="has-cream-color">${title}</h1>
    <div class="tribe-events-schedule"><h3><span>December 19</span> @ 9:00 am - 12:00 pm</h3></div>
    <div class="tribe-events-single tribe-blocks-editor m-t-50">
      <p>VOLUNTEER REGISTRATION OPEN</p><h2>Event Details</h2>
      ${paragraphs.map((p) => `<p class="wp-block-paragraph">${p}</p>`).join("\n      ")}
      <div class="wp-block-buttons"><div class="wp-block-button"><a class="wp-block-button__link" href="https://chattahoochee.wufoo.com/forms/w1y6536s019qzoo/">Register here</a></div></div>
      <div class="wp-block-column">
        <div class="title-container"><p class="title-container-label">Details</p></div>
        <div class="title-container"><p class="title-container-label">Venue</p><p>Chattahoochee Riverkeeper, 6020 River View Road SE Suite 100 Smyrna, GA 30126</p></div>
      </div>
    </div>
  </body></html>`;
}

/** The paragraphs of the Dec 19, 2026 Atlanta Cleanup page, verbatim. */
export const RIVERKEEPER_ATLANTA_CLEANUP = [
  "Chattahoochee Riverkeeper is pleased to host this last cleanup of 2026 to continue our efforts toward a Trash-Free Chattahoochee on Saturday, December 19 from 9am to 12pm. The exact address will be provided to registered volunteers a week before the event, but generally the cleanup is ITP. Rain events move the trash and we want to pick a location that needs our attention the most.",
  "Gloves and cleanup supplies provided.",
  "Will I get dirty and potentially wet? YES! Whether land based or paddling, all our cleanups involve getting in or around the river or a tributary &#8211; this is where the trash is.",
  "YOUTH PARTICIPATION: Youth between the ages of 10 (minimum age) and 16 must have a Parent/Guardian onsite under their supervision the duration of the cleanup. No drop-offs are permitted.",
  "This registration is for you only (and your children if applicable). Everyone must register individually. Thank you for volunteering!",
];
