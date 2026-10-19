import type { CategoryId } from "@/lib/categories";

// Mirrors the planned database model so sample data can later be swapped for
// collected or organizer-submitted listings without changing the UI.
// Nullable fields are ones a real source may not provide.
interface OpportunityBase {
  id: string;
  title: string;
  summary: string;
  description: string;
  imageUrl: string | null;
  category: CategoryId;
  tags: string[];
  timeZone: string;

  organizer: string;
  venueName: string | null;
  address: string | null;
  city: string;
  zip: string | null;
  lat: number | null;
  lng: number | null;

  // Unknown ages stay null and are shown as "Age requirement not listed".
  minAge: number | null;
  maxAge: number | null;
  ageNote: string | null;

  signupUrl: string;
  sourceUrl: string | null;
  collectionMethod: "sample" | "collected" | "submitted";
  isCancelled: boolean;
  /**
   * When a reviewer or a successful source update last confirmed the details
   * (ISO 8601). Null when not tracked, as for sample data.
   */
  lastVerifiedAt: string | null;
}

/** A one-time event with a start time. Each occurrence is its own listing. */
export interface DatedOpportunity extends OpportunityBase {
  kind: "event";
  // ISO 8601 timestamps with offset. endsAt is often missing from real sources.
  startsAt: string;
  endsAt: string | null;
}

/** A role without a single date, such as weekly pantry shifts. */
export interface OngoingOpportunity extends OpportunityBase {
  kind: "ongoing";
  /** Human-readable availability, e.g. "Weekly shifts, Tuesday–Saturday mornings". */
  schedule: string;
}

export type Opportunity = DatedOpportunity | OngoingOpportunity;
