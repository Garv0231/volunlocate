import { readAges } from "@/lib/discovery/ages";
import { blankCandidate } from "@/lib/discovery/extract/shared";
import { num, str, stripTags, walkObjects } from "@/lib/discovery/html";
import type { Candidate, Extraction } from "@/lib/discovery/types";

// Events published with Wix Events. Wix embeds the event data in the page as JSON
// ("wix-warmup-data"): title, start and end, time zone, street address and
// coordinates. Wix's registration status is a number whose meaning isn't published
// anywhere we can cite, so it's deliberately not read: availability stays unknown.

const WARMUP = /<script\b[^>]*id=["']wix-warmup-data["'][^>]*>([\s\S]*?)<\/script>/i;

export function extractWixEvents(html: string, pageUrl: string, sourceId: string): Extraction {
  const raw = WARMUP.exec(html)?.[1];
  if (!raw) return { candidates: [], next: [], recognized: false, reason: "the page has no embedded Wix event data any more" };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { candidates: [], next: [], recognized: false, reason: "the page's embedded Wix data couldn't be parsed" };
  }
  const origin = new URL(pageUrl).origin;
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  walkObjects(data, (node) => {
    const slug = str(node.slug);
    const title = str(node.title);
    const scheduling = node.scheduling && typeof node.scheduling === "object" ? (node.scheduling as Record<string, unknown>) : null;
    if (!slug || !title || !scheduling || !/^[a-z0-9-]+$/i.test(slug)) return;
    // Wix serves each event at /event-details/<slug> or /events/<slug>, depending on the
    // site. The link is only used if this page shows it too, as that exact address: one
    // event's slug can be the start of another's ("clean-up" and "clean-up-2").
    const shown = ["event-details", "events"]
      .map((path) => `${origin}/${path}/${slug}`)
      .find((link) => new RegExp(`${link.replace(/[.]/g, "\\.")}(?![a-z0-9-])`, "i").test(html));
    const eventUrl = shown ?? `${origin}/events/${slug}`;
    const url = shown ?? pageUrl;
    const c = blankCandidate(sourceId, url, stripTags(title));
    c.key = eventUrl;
    if (seen.has(c.key)) return;
    seen.add(c.key);

    const config = scheduling.config && typeof scheduling.config === "object" ? (scheduling.config as Record<string, unknown>) : {};
    const start = str(config.startDate) ? new Date(str(config.startDate)!) : null;
    const end = str(config.endDate) ? new Date(str(config.endDate)!) : null;
    if (config.scheduleTbd === true) {
      c.conflicts.push("the source says the date is still to be decided");
    } else if (start && !Number.isNaN(start.getTime())) {
      c.startsAt = start.toISOString();
      c.endsAt = end && !Number.isNaN(end.getTime()) && config.endDateHidden !== true ? end.toISOString() : null;
      c.timeConfirmed = true;
    }

    const place = node.location && typeof node.location === "object" ? (node.location as Record<string, unknown>) : null;
    if (place && place.tbd !== true) {
      const full = place.fullAddress && typeof place.fullAddress === "object" ? (place.fullAddress as Record<string, unknown>) : {};
      c.location.name = str(place.name);
      c.location.address = (str(full.formattedAddress) ?? str(place.address))?.replace(/,\s*USA$/, "") ?? null;
      c.location.city = str(full.city);
      c.location.zip = str(full.postalCode)?.slice(0, 5) ?? null;
      const coords = place.coordinates && typeof place.coordinates === "object" ? (place.coordinates as Record<string, unknown>) : null;
      const lat = num(coords?.lat);
      const lng = num(coords?.lng);
      if (lat !== null && lng !== null) {
        Object.assign(c.location, { lat, lng, from: "source" as const, precision: c.location.address ? ("address" as const) : ("place" as const) });
      }
    } else if (place?.tbd === true) {
      c.conflicts.push("the source says the location is still to be decided");
    }

    c.text = [str(node.description), str(node.about)].filter(Boolean).map((t) => stripTags(t!)).join(" ");
    const ages = readAges(c.text);
    Object.assign(c, { minAge: ages.minAge, guardianRequiredUnder: ages.guardianRequiredUnder, ageEvidence: ages.evidence });

    // As with registration, the embedded status number isn't documented, so only the
    // word "cancelled" in the event's own text counts.
    if (/\bcancel+ed\b/i.test(`${title} ${c.text}`)) c.cancelled = true;

    const image = node.mainImage && typeof node.mainImage === "object" ? str((node.mainImage as Record<string, unknown>).url) : null;
    c.imageUrl = image && image.startsWith("https://") ? image : null;
    // RSVPs are taken on the event's own page.
    c.signupUrl = url === eventUrl ? eventUrl : null;
    candidates.push(c);
  });
  return { candidates, next: [], recognized: true };
}
