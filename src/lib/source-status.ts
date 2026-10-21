import { checkedDate } from "@/lib/availability";
import type { AvailabilityStatus, Opportunity } from "@/lib/types";

// Results written by the automatic checker (src/data/source-status.json).
// - A confirmation (no `detail`) only moves a hand-entered timestamp forward when
//   the official page showed the same evidence again.
// - An observation (with `detail`) comes from a structured sign-up calendar that
//   shows shift availability directly (currently only Meals by Grace). It can
//   set "open" or "full", and applies only while it's newer than the hand check.
// Neither ever changes a date, age, description or link.

export interface SourceStatusEntry {
  /** When the listing's key facts were last found on its official page (ISO 8601 UTC). */
  detailsVerifiedAt?: string;
  /** When the official page last showed evidence of this availability status (ISO 8601 UTC). */
  availability?: {
    status: AvailabilityStatus;
    confirmedAt: string;
    /** Present for observations from a sign-up calendar: what it showed, in our own words. */
    detail?: string;
  };
}

export interface SourceStatusFile {
  /** Listing id → latest automated confirmations. Only successful checks are recorded. */
  listings: Record<string, SourceStatusEntry>;
}

function later(a: string | null, b: string | undefined): string | null {
  if (!b) return a;
  if (!a) return b;
  return checkedDate(b) > checkedDate(a) ? b : a;
}

/** The listing with any newer automated confirmations applied. */
export function withSourceStatus(opportunity: Opportunity, entry: SourceStatusEntry | undefined): Opportunity {
  if (!entry) return opportunity;
  const lastVerifiedAt = later(opportunity.lastVerifiedAt, entry.detailsVerifiedAt);
  let availability = opportunity.availability;
  const observed = entry.availability?.detail ? entry.availability : null;
  if (observed) {
    // An observation replaces the hand-entered status only while it's newer.
    const newer =
      availability.checkedAt === null || checkedDate(observed.confirmedAt) > checkedDate(availability.checkedAt);
    if (newer && (observed.status === "open" || observed.status === "full")) {
      availability = { status: observed.status, checkedAt: observed.confirmedAt, detail: observed.detail! };
    }
  } else if (
    // A confirmation only counts for the status it confirmed. If the catalog's status
    // was changed by hand since, the old confirmation is ignored.
    entry.availability &&
    availability.status !== "unverified" &&
    entry.availability.status === availability.status
  ) {
    const checkedAt = later(availability.checkedAt, entry.availability.confirmedAt);
    if (checkedAt !== availability.checkedAt) availability = { ...availability, checkedAt };
  }
  if (lastVerifiedAt === opportunity.lastVerifiedAt && availability === opportunity.availability) return opportunity;
  return { ...opportunity, lastVerifiedAt, availability };
}
