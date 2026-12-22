import type { FetchFailureKind } from "@/lib/source-check/fetcher";
import type { LocationPrecision, Opportunity } from "@/lib/types";

// Automatic discovery: finding volunteer opportunities that aren't in the catalog
// yet, from official pages. Nothing here publishes anything. A candidate becomes
// a listing only by passing every validation rule and then a human-reviewed pull
// request (see docs/maintaining.md "Automatic discovery").

/**
 * What we know about one fact:
 * - found: the source states it and we read it
 * - missing: the source doesn't state it
 * - unverified: the source hints at it, but not clearly enough to publish
 * - not-applicable: it doesn't apply (e.g. an end time for a role with no dates)
 */
export type FieldState = "found" | "missing" | "unverified" | "not-applicable";

export interface CandidateLocation {
  /** The venue or neighborhood as the source names it. */
  name: string | null;
  address: string | null;
  city: string | null;
  zip: string | null;
  lat: number | null;
  lng: number | null;
  /**
   * Where the location came from: the source's own coordinates, the source's
   * verified places or areas, or (for a site announced after sign-up) the page's
   * own statement, with no coordinates.
   */
  from: "source" | "places" | "areas" | "statement" | null;
  precision: LocationPrecision | null;
}

/** What the source itself says about signing up. "unknown" unless it's explicit. */
export type RegistrationSignal = "open" | "full" | "closed" | "not-yet-open" | "unknown";

/** One possible opportunity as read from a source, before any judgement. */
export interface Candidate {
  sourceId: string;
  /** Stable identity within the source (the opportunity's canonical URL, plus the date for repeating events). */
  key: string;
  /** The opportunity's own official page. */
  url: string;
  title: string;
  organizer: string | null;
  kind: "event" | "ongoing";
  /** ISO 8601 instants; null when the source gives no usable date. */
  startsAt: string | null;
  endsAt: string | null;
  /** False when only the date is known, or the stated times are in doubt. */
  timeConfirmed: boolean;
  location: CandidateLocation;
  /** The source's own description. Used to classify and to find ages; never published. */
  text: string;
  minAge: number | null;
  recommendedMinAge: number | null;
  guardianRequiredUnder: number | null;
  /** The sentence(s) the ages were read from, for the reviewer. */
  ageEvidence: string | null;
  /** Where to sign up, when the source links it; null when it gives none. */
  signupUrl: string | null;
  registration: { signal: RegistrationSignal; evidence: string | null };
  cancelled: boolean;
  imageUrl: string | null;
  /** Disagreements the extractor noticed within the source (e.g. two different start times). */
  conflicts: string[];
}

export type Extraction = {
  candidates: Candidate[];
  /** Further pages of the same listing, absolute URLs. */
  next: string[];
} & ({ recognized: true } | { recognized: false; reason: string });

export type IssueCode =
  | "missing-date"
  | "invalid-date"
  | "ended"
  | "ends-before-start"
  | "date-too-far"
  | "conflicting-times"
  | "implausible-time"
  | "invalid-url"
  | "untrusted-host"
  | "no-signup-link"
  | "signup-elsewhere"
  | "unknown-organizer"
  | "unknown-location"
  | "too-far"
  | "cancelled"
  | "unknown-project-type"
  | "empty-title"
  | "registration-closed";

export interface Issue {
  code: IssueCode;
  /** reject: never a listing. review: a person must look before it can be one. */
  severity: "reject" | "review";
  message: string;
}

export type DuplicateMatch = {
  /** The listing or earlier candidate it duplicates. */
  ofId: string;
  ofTitle: string;
  /** How it matched, in words. */
  how: string;
  /** Same opportunity, but the source now uses a different title. */
  renamed: boolean;
};

export type Decision =
  | { kind: "proposed"; listing: Opportunity; fields: Record<string, FieldState> }
  | { kind: "updated"; listing: Opportunity; changes: string[] }
  | { kind: "unchanged"; id: string }
  | { kind: "duplicate"; match: DuplicateMatch }
  | { kind: "rejected"; issues: Issue[] }
  | { kind: "review"; issues: Issue[] }
  | { kind: "ignored"; reason: string }
  | { kind: "not-relevant"; reason: string };

export interface Judged {
  candidate: Candidate;
  decision: Decision;
}

export type SourceOutcome =
  | { status: "ok"; pages: number; found: number }
  | { status: "failed"; kind: FetchFailureKind; message: string }
  /** The page loaded, but didn't look like what the extractor reads. */
  | { status: "changed"; reason: string }
  /** Loaded and recognized, but some of its data couldn't be used. */
  | { status: "incomplete"; pages: number; found: number; reason: string };

/** What's kept between runs. Only changes when something worth reviewing does. */
export interface DiscoveryState {
  sources: Record<string, { status: "ok" | "failing" | "blocked" | "changed" | "incomplete"; since: string; detail?: string }>;
}

/** A collected listing as stored in src/data/collected.json. */
export interface CollectedEntry {
  listing: Opportunity;
  discovery: {
    sourceId: string;
    key: string;
    /** "YYYY-MM-DD" the listing was first proposed. */
    firstSeen: string;
    /** Set when the source loaded fine but no longer showed it; removed on the next such run. */
    missingSince?: string;
  };
}

export interface CollectedFile {
  listings: CollectedEntry[];
}
