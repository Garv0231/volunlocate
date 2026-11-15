import { readAges } from "@/lib/discovery/ages";
import { zonedDay } from "@/lib/discovery/dates";
import { blankCandidate, nextPageLinks } from "@/lib/discovery/extract/shared";
import { jsonLdBlocks, num, resolveUrl, str, stripTags, walkObjects, withoutQuery } from "@/lib/discovery/html";
import type { Candidate, Extraction } from "@/lib/discovery/types";
import { decodeEntities } from "@/lib/source-check/text";
import { dateKey } from "@/lib/time";

// schema.org Event data (JSON-LD), which many nonprofit sites publish through
// their events plugin. Read as written, with two cautions learned from real pages:
// - "InStock" on an offer is a plugin default, not proof that sign-up is open, so
//   it's ignored. Only an explicit SoldOut is taken as a signal.
// - Some plugins print the wrong UTC offset (an 8:30 AM workday published as
//   03:30-05:00). Nothing in the data itself reveals that, so validation sends
//   implausible start times to review, and sources known to do it are read from
//   the event's own page instead (see `detail` in discovery-sources.ts).

const isEvent = (node: Record<string, unknown>) => {
  const type = node["@type"];
  return type === "Event" || (Array.isArray(type) && type.includes("Event")) || (typeof type === "string" && /Event$/.test(type));
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function instant(value: string | null): Date | null {
  if (!value || DATE_ONLY.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function extractJsonLdEvents(html: string, pageUrl: string, sourceId: string, timeZone: string): Extraction {
  const blocks = jsonLdBlocks(html);
  const next = nextPageLinks(html, (href) => resolveUrl(pageUrl, href));
  if (blocks.length === 0) {
    return { candidates: [], next, recognized: false, reason: "the page has no structured (JSON-LD) data any more" };
  }
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    walkObjects(block, (node) => {
      if (!isEvent(node)) return;
      const title = str(node.name) ? stripTags(decodeEntities(str(node.name)!)) : "";
      const url = resolveUrl(pageUrl, str(node.url)) ?? pageUrl;
      const c = blankCandidate(sourceId, url, title);

      const rawStart = str(node.startDate);
      const rawEnd = str(node.endDate);
      const start = instant(rawStart);
      const end = instant(rawEnd);
      if (start) {
        c.startsAt = start.toISOString();
        c.endsAt = end ? end.toISOString() : null;
        c.timeConfirmed = true;
      } else if (rawStart && DATE_ONLY.test(rawStart)) {
        // Only a date: the whole day, and for a multi-day run just its first day's date.
        Object.assign(c, zonedDay(rawStart, timeZone));
        if (rawEnd && DATE_ONLY.test(rawEnd) && rawEnd !== rawStart) c.endsAt = zonedDay(rawEnd, timeZone).endsAt;
      } else if (rawStart) {
        c.conflicts.push(`the start date "${rawStart}" couldn't be read`);
      }

      const status = str(node.eventStatus) ?? "";
      if (/Cancel+ed/i.test(status)) c.cancelled = true;
      if (/Postponed|Rescheduled/i.test(status)) c.conflicts.push(`the source marks this event as ${status.split("/").pop()}`);

      const place = node.location && typeof node.location === "object" ? (node.location as Record<string, unknown>) : null;
      if (place) {
        c.location.name = str(place.name) ? stripTags(str(place.name)!) : null;
        const address = place.address;
        if (typeof address === "string") {
          c.location.address = stripTags(address) || null;
        } else if (address && typeof address === "object") {
          const a = address as Record<string, unknown>;
          c.location.address = str(a.streetAddress);
          c.location.city = str(a.addressLocality);
          c.location.zip = str(a.postalCode)?.slice(0, 5) ?? null;
        }
        const geo = place.geo && typeof place.geo === "object" ? (place.geo as Record<string, unknown>) : null;
        const lat = num(geo?.latitude) ?? (str(geo?.latitude) ? Number(str(geo?.latitude)) : null);
        const lng = num(geo?.longitude) ?? (str(geo?.longitude) ? Number(str(geo?.longitude)) : null);
        if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
          Object.assign(c.location, { lat, lng, from: "source" as const, precision: c.location.address ? ("address" as const) : ("place" as const) });
        }
      }

      const organizer = node.organizer && typeof node.organizer === "object" ? str((node.organizer as Record<string, unknown>).name) : null;
      const description = str(node.description) ? stripTags(decodeEntities(str(node.description)!)) : "";
      // The organizer named in the data is often a role ("Volunteer Specialist"); kept as text for classifying.
      c.text = [organizer ? `Organizer: ${stripTags(organizer)}.` : "", description].filter(Boolean).join(" ");
      Object.assign(c, pickAges(c.text));

      const offers = Array.isArray(node.offers) ? node.offers : node.offers ? [node.offers] : [];
      if (offers.some((o) => o && typeof o === "object" && /SoldOut/i.test(String((o as Record<string, unknown>).availability ?? "")))) {
        c.registration = { signal: "full", evidence: "the event's structured data says it is sold out" };
      }

      const image = typeof node.image === "string" ? node.image : node.image && typeof node.image === "object" ? str((node.image as Record<string, unknown>).url) : null;
      c.imageUrl = resolveUrl(pageUrl, image);

      // One listing per occurrence: the same page with another date is another candidate.
      c.key = `${withoutQuery(url)}#${c.startsAt ? dateKey(new Date(c.startsAt), timeZone) : "undated"}`;
      if (seen.has(c.key)) return;
      seen.add(c.key);
      candidates.push(c);
    });
  }
  return { candidates, next, recognized: true };
}

function pickAges(text: string): Pick<Candidate, "minAge" | "guardianRequiredUnder" | "ageEvidence"> {
  const ages = readAges(text);
  return { minAge: ages.minAge, guardianRequiredUnder: ages.guardianRequiredUnder, ageEvidence: ages.evidence };
}
