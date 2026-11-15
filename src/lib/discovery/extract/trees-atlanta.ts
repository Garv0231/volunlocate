import { monthIndex, MONTH_RE, parseTimeRange, resolveDate, WEEKDAY_RE, weekdayIndex, zonedDay, zonedRange } from "@/lib/discovery/dates";
import { blankCandidate } from "@/lib/discovery/extract/shared";
import { resolveUrl, stripTags, withoutQuery } from "@/lib/discovery/html";
import type { Candidate, Extraction } from "@/lib/discovery/types";

// Trees Atlanta's public events calendar (https://www.treesatlanta.org/get-involved/events/).
// Each event is a ".partial-post" card:
//   <a href="/get-involved/events/<slug>-<id>"> … <div class="circle volunteer"></div>
//   <h3>Tree Planting in Candler Park</h3>
//   <div class="time-place">Sat Nov 21 <span>|</span> 9am-12pm <span>|</span> Candler Park</div>
// The year isn't printed, so it's inferred and checked against the weekday. Open
// spots and age details are in a sign-up frame the checker isn't allowed to read
// (robots.txt), so neither is taken from here.

const CARD = /<div class="partial-post">([\s\S]*?)<\/a>\s*<\/div>/g;
const WHEN = new RegExp(`^(${WEEKDAY_RE})\\s+(${MONTH_RE})\\.?\\s+(\\d{1,2})$`, "i");

export function extractTreesAtlantaCalendar(html: string, pageUrl: string, sourceId: string, timeZone: string, now: Date): Extraction {
  const more = /<a\b[^>]*\bid=["']paginate["'][^>]*>/i.exec(html)?.[0] ?? /<a\b[^>]*class=["'][^"']*\bload-more\b[^"']*["'][^>]*>/i.exec(html)?.[0];
  const nextUrl = resolveUrl(pageUrl, more ? /\bhref=["']([^"']+)["']/i.exec(more)?.[1] : null);
  const next = nextUrl ? [nextUrl] : [];
  const cards = [...html.matchAll(CARD)].map((m) => m[1]);
  if (cards.length === 0) {
    // The listing container without cards is an empty calendar; no container means the page changed.
    return html.includes('id="event-listing-target"')
      ? { candidates: [], next, recognized: true }
      : { candidates: [], next, recognized: false, reason: "the events calendar no longer has its list of event cards" };
  }
  const candidates: Candidate[] = [];
  let unreadable = 0;
  for (const card of cards) {
    const href = /<a\b[^>]*\bhref=["']([^"']+)["']/i.exec(card)?.[1];
    const url = resolveUrl(pageUrl, href);
    const title = stripTags(/<h3[^>]*>([\s\S]*?)<\/h3>/i.exec(card)?.[1] ?? "");
    const timePlace = /class=["']time-place["'][^>]*>([\s\S]*?)<\/div>/i.exec(card)?.[1];
    if (!url || !title || !timePlace) {
      unreadable += 1;
      continue;
    }
    // Only volunteer projects; classes, tours and community events are other categories.
    const categories = [...card.matchAll(/class=["']circle ([a-z-]+)["']/g)].map((m) => m[1]);
    const c = blankCandidate(sourceId, withoutQuery(url), title);
    c.text = `Categories: ${categories.join(", ") || "none"}. ${stripTags(/<p[^>]*>([\s\S]*?)<\/p>/i.exec(card)?.[1] ?? "")}`;

    const [when, time, area] = timePlace.split(/<span[^>]*>\s*\|\s*<\/span>/i).map((part) => stripTags(part));
    const w = WHEN.exec(when ?? "");
    const weekday = w ? weekdayIndex(w[1]) : null;
    const month = w ? monthIndex(w[2]) : null;
    const date = w && month !== null ? resolveDate(month, Number(w[3]), weekday, now, timeZone) : null;
    if (!date) {
      c.conflicts.push(`the date "${when ?? ""}" couldn't be read, or doesn't fall on that weekday in the coming year`);
    } else {
      const range = time ? parseTimeRange(time) : null;
      Object.assign(c, range ? zonedRange(date, range, timeZone) : zonedDay(date, timeZone));
      c.timeConfirmed = range !== null;
      if (time && !range) c.conflicts.push(`the time "${time}" couldn't be read`);
    }

    // "Tree Planting in Candler Park" names the place more exactly than the area label.
    const place = /\b(?:in|at)\s+(?:the\s+)?(.+)$/i.exec(title)?.[1]?.trim() ?? null;
    c.location.name = place ?? area ?? null;
    c.location.city = area ?? null;

    const image = /<img\b[^>]*\bsrc=["']([^"']+)["']/i.exec(card)?.[1];
    c.imageUrl = resolveUrl(pageUrl, image);
    // Sign-up is on the event's own page.
    c.signupUrl = c.url;
    candidates.push(c);
  }
  if (unreadable > cards.length / 2) {
    return { candidates, next, recognized: false, reason: `${unreadable} of ${cards.length} event cards couldn't be read` };
  }
  return { candidates, next, recognized: true };
}
