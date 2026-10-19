import type { CategoryId } from "@/lib/categories";

// The listing model shared by curated, collected and organizer-submitted
// opportunities. Nullable fields are ones a real source may not provide.

/** A photo published by the hosting organization, credited to it. */
export interface OpportunityImage {
  url: string;
  alt: string;
  /** Who the photo belongs to, e.g. "Trees Atlanta". */
  credit: string;
  /** The official page the photo was taken from. */
  sourceUrl: string;
}

/** Where students sign up. VolunLocate never registers anyone itself. */
export interface Signup {
  /** The organization's own registration page, application or shift calendar. */
  url: string;
  /** Button text describing the real action, e.g. "Choose a shift on VolunteerHub". */
  label: string;
  /** What happens next on the organization's site. */
  note: string | null;
}

/**
 * How precise the coordinates are: a street address, a named place such as a
 * park, an approximate area (neighborhood or ZIP code), or several sites.
 */
export type LocationPrecision = "address" | "place" | "area" | "multiple";

interface OpportunityBase {
  id: string;
  title: string;
  summary: string;
  description: string;
  image: OpportunityImage | null;
  category: CategoryId;
  tags: string[];
  timeZone: string;

  organizer: string;
  venueName: string | null;
  /** Full street address line, when the source gives one. */
  address: string | null;
  /** City, or a short area description for multi-site listings. */
  city: string;
  zip: string | null;
  lat: number | null;
  lng: number | null;
  locationPrecision: LocationPrecision;

  // Unknown ages stay null and are shown as "Age requirement not listed".
  minAge: number | null;
  maxAge: number | null;
  /** An organization's suggested age, which doesn't exclude anyone. */
  recommendedMinAge: number | null;
  /** Volunteers younger than this must be accompanied by a parent or guardian. */
  guardianRequiredUnder: number | null;
  ageNote: string | null;

  signup: Signup;
  /** The official page the listing's details were verified against. */
  sourceUrl: string;
  /** Availability caveats from the source, such as waitlists or when applications open. */
  availabilityNote: string | null;
  collectionMethod: "curated" | "collected" | "submitted";
  isCancelled: boolean;
  /**
   * When a reviewer or a successful source update last confirmed the details
   * (ISO 8601). Null when not tracked.
   */
  lastVerifiedAt: string | null;
}

/** A one-time event with a start time. Each occurrence is its own listing. */
export interface DatedOpportunity extends OpportunityBase {
  kind: "event";
  // ISO 8601 timestamps with offset. endsAt is often missing from real sources.
  startsAt: string;
  endsAt: string | null;
  /** False when only the date is announced; startsAt/endsAt then span that whole day. */
  timeConfirmed: boolean;
}

/** A role without a single date, such as weekly pantry shifts. */
export interface OngoingOpportunity extends OpportunityBase {
  kind: "ongoing";
  /** Human-readable availability, e.g. "Weekly shifts, Tuesday–Saturday mornings". */
  schedule: string;
}

export type Opportunity = DatedOpportunity | OngoingOpportunity;
