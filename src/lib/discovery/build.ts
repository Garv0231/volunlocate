import type { DiscoverySource, ListingDraft } from "@/data/discovery-sources";
import { isAllowedImageUrl } from "@/lib/catalog-rules";
import type { resolveLocation } from "@/lib/discovery/validate";
import type { Candidate, FieldState } from "@/lib/discovery/types";
import { dateKey } from "@/lib/time";
import type { DatedOpportunity, Opportunity, SignupAvailability } from "@/lib/types";

// Turns a validated candidate into a catalog listing. Everything stated comes from
// the candidate (what the source said) or the source's draft (written from facts
// the organization publishes). Unknowns stay null; sign-up is never marked open.

export function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A readable, stable ID such as "trees-atlanta-tree-pruning-in-grant-park-2026-11-21". */
export function listingId(c: Candidate, source: DiscoverySource, title: string, timeZone: string, taken: ReadonlySet<string>): string {
  const date = c.startsAt ? dateKey(new Date(c.startsAt), timeZone) : null;
  const base = [source.idPrefix, slug(title).slice(0, 60).replace(/-+$/, ""), date].filter(Boolean).join("-");
  if (!taken.has(base)) return base;
  // The same project twice in a day: tell them apart by start time.
  const time = c.startsAt ? new Date(c.startsAt).toISOString().slice(11, 16).replace(":", "") : "";
  for (const candidate of [`${base}-${time}z`, ...Array.from({ length: 20 }, (_, i) => `${base}-${i + 2}`)]) {
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.parse(c.startsAt ?? "") || taken.size}`;
}

function availability(c: Candidate, draft: ListingDraft, today: string): SignupAvailability {
  // Only what the source states outright. "open" is never taken from a listing
  // page: openings change by the hour and nothing here re-checks them.
  if (c.registration.signal === "full" && c.registration.evidence) {
    return { status: "full", checkedAt: today, detail: `When checked, ${c.registration.evidence}. Check the event page in case a spot opens up.` };
  }
  if (c.registration.signal === "not-yet-open" && c.registration.evidence) {
    return { status: "not-yet-open", checkedAt: today, detail: c.registration.evidence };
  }
  return { status: "unverified", checkedAt: null, detail: draft.availabilityDetail };
}

export function buildListing(
  c: Candidate,
  source: DiscoverySource,
  draft: ListingDraft,
  location: ReturnType<typeof resolveLocation>,
  options: { id: string; today: string; timeZone: string },
): { listing: Opportunity; fields: Record<string, FieldState> } {
  const image =
    c.imageUrl && draft.image && isAllowedImageUrl(c.imageUrl)
      ? { url: c.imageUrl, alt: draft.image.alt, credit: draft.image.credit, sourceUrl: c.url }
      : null;
  const minAge = c.minAge ?? draft.ages?.minAge ?? null;
  const guardianRequiredUnder = c.guardianRequiredUnder ?? draft.ages?.guardianRequiredUnder ?? null;
  const childrenNeedAdult = guardianRequiredUnder === null ? draft.ages?.childrenNeedAdult : undefined;
  const listing: DatedOpportunity = {
    id: options.id,
    title: draft.title ?? c.title,
    summary: draft.summary,
    description: draft.description,
    image,
    category: draft.category,
    tags: draft.tags,
    timeZone: options.timeZone,
    organizer: source.organizer,
    venueName: location.venueName,
    address: location.address,
    city: location.city ?? "",
    zip: location.zip,
    lat: location.lat,
    lng: location.lng,
    locationPrecision: location.precision ?? "area",
    ...(location.precision === "area" && location.source ? { locationSource: location.source } : {}),
    ...(location.precision === "undisclosed" && location.note ? { locationNote: location.note } : {}),
    minAge,
    maxAge: null,
    recommendedMinAge: draft.ages?.recommendedMinAge ?? null,
    guardianRequiredUnder,
    ...(childrenNeedAdult ? { childrenNeedAdult: true } : {}),
    ageNote: draft.ageNote,
    signup: { url: c.signupUrl ?? c.url, ...draft.signup },
    availability: availability(c, draft, options.today),
    sourceUrl: c.url,
    collectionMethod: "collected",
    isCancelled: false,
    lastVerifiedAt: options.today,
    kind: "event",
    startsAt: c.startsAt!,
    endsAt: c.endsAt,
    timeConfirmed: c.timeConfirmed,
  };
  const fields: Record<string, FieldState> = {
    name: "found",
    organization: "found",
    date: "found",
    "start and end time": c.timeConfirmed ? (c.endsAt ? "found" : "unverified") : "missing",
    // A site that's only announced after sign-up isn't stated, even though it's listed.
    location: location.from && location.from !== "statement" ? "found" : "missing",
    description: c.text.trim() ? "found" : "missing",
    "age requirements": minAge !== null || guardianRequiredUnder !== null ? "found" : "missing",
    "sign-up link": c.signupUrl ? "found" : "missing",
    "registration status": c.registration.signal === "unknown" ? "unverified" : "found",
    "registration required": "unverified",
    image: image ? "found" : c.imageUrl ? "unverified" : "missing",
  };
  return { listing, fields };
}
