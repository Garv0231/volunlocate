import { type DiscoverySource, type Place, REGION_CENTER } from "@/data/discovery-sources";
import type { Candidate, CandidateLocation, Issue } from "@/lib/discovery/types";
import { distanceMiles } from "@/lib/geo";
import { zonedParts } from "@/lib/time";

// The rules a discovered candidate must pass before it can be proposed. They are
// deliberately conservative: anything unclear becomes a "review" issue for a
// person, and anything that can't be a listing is rejected with the reason.
// Nothing here marks sign-up as open; that needs explicit evidence elsewhere.

const DAY_MS = 86_400_000;
/** Events further ahead than this are probably a wrong year. */
export const MAX_DAYS_AHEAD = 400;

const placeKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * A verified place by any of its names, from one source's own list only: the same
 * name can be a different place for another organization. A trailing note in
 * parentheses is ignored ("Grant Park (New Time)" is Grant Park), but nothing else
 * is loosened: the name has to be the place's name.
 */
export function findPlace(name: string | null, places: readonly Place[]): Place | null {
  if (!name) return null;
  const keys = new Set([placeKey(name), placeKey(name.replace(/\s*\([^()]*\)\s*$/, ""))]);
  return places.find((p) => p.names.some((n) => keys.has(placeKey(n)))) ?? null;
}

/**
 * Where a candidate is, using only what's verified: the source's own coordinates,
 * the source's fixed address, or a place on our checked list. Coordinates are
 * never guessed from a name.
 */
export function resolveLocation(c: Candidate, source: DiscoverySource): CandidateLocation & { venueName: string | null } {
  const { location } = c;
  if (location.lat !== null && location.lng !== null && location.from === "source") {
    return { ...location, venueName: location.name };
  }
  // Only the venue's own name identifies a verified place. The area label (Trees
  // Atlanta's "Candler Park" neighborhood under "Tree Planting in Goldsboro Park")
  // never does: matching it once gave Goldsboro Park the name and coordinates of
  // Candler Park, a different park. Without a match, the candidate goes to review.
  const place = source.fixedLocation ?? findPlace(location.name, source.places ?? []);
  if (!place) return { ...location, lat: null, lng: null, from: null, precision: null, venueName: location.name };
  return {
    name: location.name ?? place.venueName,
    address: place.address,
    city: place.city,
    zip: place.zip,
    lat: place.lat,
    lng: place.lng,
    from: "places",
    precision: place.precision,
    venueName: place.venueName,
  };
}

function hostAllowed(url: string, hosts: string[]): boolean | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return hosts.includes(u.hostname);
  } catch {
    return null;
  }
}

export function validateCandidate(c: Candidate, source: DiscoverySource, timeZone: string, now: Date): Issue[] {
  const issues: Issue[] = [];
  const reject = (code: Issue["code"], message: string) => issues.push({ code, severity: "reject", message });
  const review = (code: Issue["code"], message: string) => issues.push({ code, severity: "review", message });

  if (!c.title.trim()) reject("empty-title", "the source gives no title");
  if (c.cancelled) reject("cancelled", "the source marks it as cancelled");

  const pageHost = hostAllowed(c.url, source.allowedHosts);
  if (pageHost === null) reject("invalid-url", `its page address isn't a usable https link (${c.url.slice(0, 120)})`);
  else if (!pageHost) reject("untrusted-host", `its page is on ${new URL(c.url).hostname}, which isn't one of ${source.organizer}'s sites`);

  if (c.signupUrl) {
    const signupHost = hostAllowed(c.signupUrl, source.allowedHosts);
    if (signupHost === null) reject("invalid-url", `its sign-up link isn't a usable https link (${c.signupUrl.slice(0, 120)})`);
    else if (!signupHost) review("signup-elsewhere", `its sign-up link goes to ${new URL(c.signupUrl).hostname}; check that it's the organization's own form`);
  } else if (!source.signupOnEventPage) {
    review("no-signup-link", "the source gives no sign-up link");
  }

  if (c.kind === "event") {
    const start = c.startsAt ? Date.parse(c.startsAt) : NaN;
    const end = c.endsAt ? Date.parse(c.endsAt) : NaN;
    if (!c.startsAt) {
      reject("missing-date", c.conflicts[0] ?? "the source gives no date");
    } else if (Number.isNaN(start) || (c.endsAt !== null && Number.isNaN(end))) {
      reject("invalid-date", `its date couldn't be read (${c.startsAt}${c.endsAt ? ` to ${c.endsAt}` : ""})`);
    } else {
      if (c.endsAt !== null && end < start) reject("ends-before-start", "it ends before it starts");
      // Without an end time, an event counts as over three hours after it starts.
      const over = Number.isNaN(end) ? start + 3 * 60 * 60_000 : end;
      if (over <= now.getTime()) reject("ended", "it has already ended");
      if (start - now.getTime() > MAX_DAYS_AHEAD * DAY_MS) {
        review("date-too-far", `it's more than ${MAX_DAYS_AHEAD} days away, which may be the wrong year`);
      }
      if (c.timeConfirmed) {
        const hour = zonedParts(new Date(start), timeZone).hour;
        const hours = Number.isNaN(end) ? null : (end - start) / 3_600_000;
        if (hour < 6 || hour >= 22) review("implausible-time", `it's listed as starting at ${hour}:00 local time, which looks wrong`);
        if (hours !== null && hours > 12) review("implausible-time", `it's listed as lasting ${Math.round(hours)} hours, which looks wrong`);
      }
    }
  }
  // Something the source itself contradicts can't be published as fact.
  if (c.startsAt) for (const conflict of c.conflicts) review("conflicting-times", conflict);

  if (!(source.organizer || c.organizer || "").trim()) review("unknown-organizer", "the source doesn't say which organization runs it");

  const location = resolveLocation(c, source);
  if (location.lat === null || location.lng === null) {
    review(
      "unknown-location",
      location.name
        ? `"${location.name}" isn't among the verified places for ${source.name} (its \`places\` in discovery-sources.ts), so it has no checked coordinates`
        : "the source doesn't say where it is",
    );
  } else {
    const miles = distanceMiles(REGION_CENTER, { lat: location.lat, lng: location.lng });
    if (miles > source.maxMiles) reject("too-far", `it's about ${Math.round(miles)} miles from Alpharetta, outside the area the site covers`);
  }

  if (c.registration.signal === "closed") reject("registration-closed", c.registration.evidence ?? "the source says registration is closed");
  return issues;
}

/** Whether a candidate is the kind of thing the source is watched for, and if not, why. */
export function relevance(c: Candidate, source: DiscoverySource, timeZone: string): string | null {
  const haystack = `${c.title}. ${c.text}`;
  if (!source.include.test(haystack)) return "not a volunteer opportunity (no volunteer wording)";
  if (source.exclude?.test(c.title)) return `excluded by rule (${source.exclude.source.slice(0, 60)})`;
  if (source.weekendsOnly && c.startsAt) {
    const p = zonedParts(new Date(c.startsAt), timeZone);
    const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
    if (weekday !== 0 && weekday !== 6) return "on a weekday, during school hours";
  }
  return null;
}
