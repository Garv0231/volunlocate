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
  /**
   * Button text for the real action, e.g. "Choose a shift on VolunteerHub". Only shown
   * while the availability check found sign-up open (or a waitlist); otherwise the
   * button is a neutral "Check …" link built from `site`.
   */
  label: string;
  /** The site the link opens, e.g. "VolunteerHub" or "Trees Atlanta". */
  site: string;
  /** What happens next on the organization's site. */
  note: string | null;
}

/**
 * What the official sign-up page showed when it was last checked. A legitimate
 * ongoing program can still have no shifts open right now.
 *
 * - open: shifts, spots or an application were open
 * - full: the event or shifts exist but every spot was taken
 * - none-listed: the sign-up page listed no shifts or events
 * - waitlist: the organization takes applications for a waitlist
 * - not-yet-open: registration opens later
 * - unverified: we couldn't check (login wall, robots.txt, no public listing)
 */
export type AvailabilityStatus = "open" | "full" | "none-listed" | "waitlist" | "not-yet-open" | "unverified";

export interface SignupAvailability {
  status: AvailabilityStatus;
  /** Date the sign-up destination was checked ("YYYY-MM-DD"); null when it couldn't be. */
  checkedAt: string | null;
  /** What the page showed, or why it couldn't be checked, in plain words for students. */
  detail: string;
  /**
   * Set (from the automatic checker's results) when a later successful check of the
   * official page couldn't confirm this status. The status, checkedAt and detail stay
   * as the last reliable result, and the site shows "Openings not confirmed".
   */
  unconfirmedAt?: string;
  /** Why the later check couldn't confirm it, in plain words for students. */
  unconfirmedReason?: string;
}

/**
 * How precise a listing's location is. The four tiers for a single site:
 * - "address": a geocoded street address.
 * - "place": a named venue such as a park, with hand-checked coordinates.
 * - "area": approximate. The coordinates are the center of an officially published
 *   boundary the source names (a ZIP code, city limits, an official neighborhood),
 *   never a guess or a map label; `locationSource` records which.
 * - "undisclosed": the organizer hasn't announced the site (it's sent after
 *   sign-up). No coordinates, ever; `locationNote` says what the source states.
 * "multiple" is a program that runs at several sites, also without coordinates.
 */
export type LocationPrecision = "address" | "place" | "area" | "undisclosed" | "multiple";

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
  /**
   * For "area": where the approximate coordinates come from, shown to visitors,
   * e.g. "the center of ZIP code 30040". Required for "area", unused otherwise.
   */
  locationSource?: string;
  /**
   * For "undisclosed": what the organizer says about the site, shown to visitors,
   * e.g. "Sent to registered volunteers a week before." Required for "undisclosed".
   */
  locationNote?: string;

  // Unknown ages stay null and are shown as "Age requirement not listed".
  minAge: number | null;
  maxAge: number | null;
  /** An organization's suggested age, which doesn't exclude anyone. */
  recommendedMinAge: number | null;
  /** Volunteers younger than this must be accompanied by a parent or guardian. */
  guardianRequiredUnder: number | null;
  /**
   * The source says children need an adult (accompanying or supervising) but gives
   * no age cutoff. Shown as a label; never used by the age filter. Use
   * guardianRequiredUnder instead whenever the source states an age.
   */
  childrenNeedAdult?: boolean;
  ageNote: string | null;

  signup: Signup;
  availability: SignupAvailability;
  /** The official page the listing's details were verified against. */
  sourceUrl: string;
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
