import { checkedDate } from "@/lib/availability";
import { addDays, zonedTime } from "@/lib/time";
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
  /**
   * A later successful check that couldn't confirm `status` (the status shown at the
   * time). The site then shows "Openings not confirmed" while keeping the last
   * reliable status and date as history. Failed requests never set this.
   */
  unconfirmed?: { status: AvailabilityStatus; since: string; reason: string };
}

export interface SourceStatusFile {
  /** Listing id → latest automated confirmations. Only successful checks are recorded. */
  listings: Record<string, SourceStatusEntry>;
}

/** Observations may only set these statuses; anything else in the file is ignored. */
export function isValidObservation(status: AvailabilityStatus): status is "open" | "full" {
  return status === "open" || status === "full";
}

/**
 * Whether an automated observation is newer than the hand-entered check in the
 * catalog. A bare date ("YYYY-MM-DD") has no time of day, so it counts until the end
 * of that day in the listing's time zone: a manual check always wins over automated
 * evidence from the same day. Full timestamps are compared exactly, and the manual
 * check wins a tie.
 */
export function observationSupersedes(confirmedAt: string, manualCheckedAt: string | null, timeZone: string): boolean {
  if (manualCheckedAt === null) return true;
  const observed = checkedDate(confirmedAt);
  if (manualCheckedAt.length === 10) {
    return observed >= zonedTime(addDays(manualCheckedAt, 1), "00:00", timeZone);
  }
  // Exact comparison; the manual check wins a tie.
  return observed > checkedDate(manualCheckedAt);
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
    if (
      isValidObservation(observed.status) &&
      observationSupersedes(observed.confirmedAt, availability.checkedAt, opportunity.timeZone)
    ) {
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
  // Applies only to the status it was about, and only while it's newer than the last
  // confirmation (hand check or observation) of that status.
  const unconfirmed = entry.unconfirmed;
  if (
    unconfirmed &&
    availability.status !== "unverified" &&
    unconfirmed.status === availability.status &&
    unconfirmed.reason?.trim() &&
    observationSupersedes(unconfirmed.since, availability.checkedAt, opportunity.timeZone)
  ) {
    availability = { ...availability, unconfirmedAt: unconfirmed.since, unconfirmedReason: unconfirmed.reason };
  }
  if (lastVerifiedAt === opportunity.lastVerifiedAt && availability === opportunity.availability) return opportunity;
  return { ...opportunity, lastVerifiedAt, availability };
}
