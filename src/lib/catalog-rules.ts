import { IMAGE_SOURCES } from "@/config/image-sources";
import { CHECK_TIMESTAMP, checkedDate } from "@/lib/availability";
import type { Opportunity } from "@/lib/types";

// Data-quality rules every listing must pass. Used by the tests and by
// `npm run catalog:check`.

const PLACEHOLDER_HOSTS = ["example.org", "example.com", "localhost"];

function isOfficialHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !PLACEHOLDER_HOSTS.some((h) => url.hostname.endsWith(h));
  } catch {
    return false;
  }
}

/** Whether next/image is configured to load this URL (see src/config/image-sources.ts). */
export function isAllowedImageUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return IMAGE_SOURCES.some((source) => {
    if (`${source.protocol}:` !== url.protocol || source.hostname !== url.hostname) return false;
    const prefix = source.pathname.replace(/\*\*$/, "");
    if (!url.pathname.startsWith(prefix)) return false;
    return !("search" in source) || source.search === url.search;
  });
}

/** Problems that make a listing unfit to publish, as human-readable strings. */
export function catalogProblems(listings: Opportunity[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const o of listings) {
    const label = `${o.id} (${o.organizer})`;
    if (ids.has(o.id)) problems.push(`${label}: duplicate id`);
    ids.add(o.id);
    for (const field of ["title", "summary", "description", "organizer", "city"] as const) {
      if (!o[field].trim()) problems.push(`${label}: empty ${field}`);
    }
    if (!isOfficialHttpsUrl(o.signup.url)) problems.push(`${label}: signup URL must be an official https link`);
    if (!o.signup.label.trim()) problems.push(`${label}: signup label is empty`);
    if (!o.signup.site.trim()) problems.push(`${label}: signup site is empty`);
    problems.push(...availabilityProblems(o).map((p) => `${label}: ${p}`));
    if (o.childrenNeedAdult && o.guardianRequiredUnder !== null) {
      problems.push(`${label}: use guardianRequiredUnder or childrenNeedAdult, not both`);
    }
    if (o.childrenNeedAdult && !o.ageNote?.trim()) {
      problems.push(`${label}: childrenNeedAdult needs an ageNote with the source's wording`);
    }
    if (!isOfficialHttpsUrl(o.sourceUrl)) problems.push(`${label}: source URL must be an official https link`);
    if (o.collectionMethod === "curated" && !o.lastVerifiedAt) {
      problems.push(`${label}: curated listings need lastVerifiedAt`);
    }
    if (o.lastVerifiedAt && Number.isNaN(Date.parse(o.lastVerifiedAt))) {
      problems.push(`${label}: lastVerifiedAt is not a valid date`);
    }
    if (o.image) {
      if (!isAllowedImageUrl(o.image.url)) problems.push(`${label}: image host/path isn't in image-sources.ts`);
      if (!o.image.alt.trim() || !o.image.credit.trim()) problems.push(`${label}: image needs alt text and credit`);
      if (!isOfficialHttpsUrl(o.image.sourceUrl)) problems.push(`${label}: image source URL must be https`);
    }
    problems.push(...locationProblems(o).map((p) => `${label}: ${p}`));
    if (o.kind === "event") {
      if (Number.isNaN(Date.parse(o.startsAt))) problems.push(`${label}: startsAt is not a valid date`);
      if (o.endsAt && Date.parse(o.endsAt) < Date.parse(o.startsAt)) problems.push(`${label}: ends before it starts`);
    } else if (!o.schedule.trim()) {
      problems.push(`${label}: ongoing roles need a schedule`);
    }
  }
  return problems;
}

/** Availability must say what was seen and when, or admit it wasn't checked. */
/**
 * The location tiers (see LocationPrecision): exact and venue locations have
 * coordinates; approximate ones say where their coordinates come from; a site
 * that hasn't been announced, or a multi-site program, never has coordinates.
 */
export function locationProblems(o: Opportunity): string[] {
  const problems: string[] = [];
  const hasCoords = o.lat !== null && o.lng !== null;
  const noCoords = o.locationPrecision === "multiple" || o.locationPrecision === "undisclosed";
  if (noCoords && hasCoords) problems.push(`${o.locationPrecision} listings never have coordinates`);
  if (!noCoords && !hasCoords) problems.push(`${o.locationPrecision} listings need coordinates`);
  if ((o.lat === null) !== (o.lng === null)) problems.push("lat and lng must both be set or both be null");
  if (o.locationPrecision === "area" && !o.locationSource?.trim()) {
    problems.push('approximate ("area") locations need a locationSource saying which official boundary the coordinates are the center of');
  }
  if (o.locationPrecision !== "area" && o.locationSource !== undefined) problems.push('locationSource is only for "area" locations');
  if (o.locationPrecision === "undisclosed" && !o.locationNote?.trim()) {
    problems.push("undisclosed locations need a locationNote with what the organizer says about the site");
  }
  if (o.locationPrecision !== "undisclosed" && o.locationNote !== undefined) problems.push('locationNote is only for "undisclosed" locations');
  return problems;
}

export function availabilityProblems(o: Opportunity): string[] {
  const { status, checkedAt, detail, unconfirmedAt, unconfirmedReason } = o.availability;
  const problems: string[] = [];
  if (unconfirmedAt !== undefined) {
    if (status === "unverified") problems.push("an unverified status can't also be marked unconfirmed");
    if (!CHECK_TIMESTAMP.test(unconfirmedAt) || Number.isNaN(checkedDate(unconfirmedAt).getTime())) {
      problems.push("unconfirmedAt must be a date or ISO 8601 UTC timestamp");
    }
    if (!unconfirmedReason?.trim()) problems.push("unconfirmedAt needs an unconfirmedReason");
  }
  if (!detail.trim()) problems.push("availability needs a detail explaining what was seen or why it wasn't checked");
  if (status === "unverified") {
    if (checkedAt !== null) problems.push("unverified availability can't have a checkedAt date");
  } else if (!checkedAt || !CHECK_TIMESTAMP.test(checkedAt) || Number.isNaN(checkedDate(checkedAt).getTime())) {
    problems.push(`"${status}" availability needs the date it was checked (YYYY-MM-DD or ISO 8601 UTC)`);
  }
  return problems;
}
