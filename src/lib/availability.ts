import { formatLongDate } from "@/lib/time";
import type { AvailabilityStatus, Opportunity } from "@/lib/types";

// Whether sign-up is actually possible right now, kept separate from whether the
// program exists. An ongoing role can be legitimate while its sign-up page has no
// shifts, so the site never offers "Choose a shift" unless the check found one.

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How long a check stays trustworthy. Event spots fill quickly; waitlists and
 * opening dates change slowly. After this, the listing says openings aren't confirmed.
 */
export const AVAILABILITY_FRESH_DAYS: Record<Exclude<AvailabilityStatus, "unverified">, Record<Opportunity["kind"], number>> = {
  open: { event: 7, ongoing: 14 },
  full: { event: 7, ongoing: 14 },
  "none-listed": { event: 7, ongoing: 14 },
  waitlist: { event: 30, ongoing: 30 },
  "not-yet-open": { event: 30, ongoing: 30 },
};

const STATUS_LABELS: Record<AvailabilityStatus, string> = {
  open: "Sign-up open",
  full: "Full",
  "none-listed": "No openings listed",
  waitlist: "Waitlist only",
  "not-yet-open": "Sign-up not open yet",
  unverified: "Openings not confirmed",
};

export interface AvailabilityView {
  /** The status to show: the checked status, or "unverified" once the check is outdated. */
  status: AvailabilityStatus;
  label: string;
  detail: string;
  /** "October 19, 2026", or null when never checked. */
  checkedOn: string | null;
  /** True when the check is older than its freshness window. */
  outdated: boolean;
  /** "October 23, 2026" when a later check couldn't confirm the status, else null. */
  unconfirmedOn: string | null;
}

/** Hand-entered check dates ("YYYY-MM-DD") or machine-written ISO 8601 UTC timestamps. */
export const CHECK_TIMESTAMP = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z)?$/;

/** A check timestamp as a Date. A bare date means midday UTC, which is the same day in Eastern Time. */
export function checkedDate(checkedAt: string): Date {
  return checkedAt.length === 10 ? new Date(`${checkedAt}T12:00:00Z`) : new Date(checkedAt);
}

export function availabilityView(opportunity: Opportunity, now: Date): AvailabilityView {
  const { status, checkedAt, detail, unconfirmedAt, unconfirmedReason } = opportunity.availability;
  const checkedOn = checkedAt ? formatLongDate(checkedDate(checkedAt), opportunity.timeZone) : null;
  const unconfirmedOn =
    status !== "unverified" && unconfirmedAt ? formatLongDate(checkedDate(unconfirmedAt), opportunity.timeZone) : null;
  const outdated =
    status !== "unverified" &&
    checkedAt !== null &&
    now.getTime() - checkedDate(checkedAt).getTime() > AVAILABILITY_FRESH_DAYS[status][opportunity.kind] * DAY_MS;

  // A later check that couldn't confirm the status: keep the last reliable result as
  // history, but don't present it as current. Never turns into "full" or "open".
  if (unconfirmedOn) {
    return {
      status: "unverified",
      label: STATUS_LABELS.unverified,
      detail: `When last confirmed on ${checkedOn}: ${STATUS_LABELS[status].toLowerCase()}. A check on ${unconfirmedOn} couldn't confirm it: ${unconfirmedReason ?? "the page no longer showed the same evidence."} Check the organizer's page.`,
      checkedOn,
      outdated,
      unconfirmedOn,
    };
  }
  if (outdated) {
    return {
      status: "unverified",
      label: STATUS_LABELS.unverified,
      detail: `When last checked on ${checkedOn}: ${STATUS_LABELS[status].toLowerCase()}. ${detail} This may have changed, so check the organizer's page.`,
      checkedOn,
      outdated,
      unconfirmedOn: null,
    };
  }
  return { status, label: STATUS_LABELS[status], detail, checkedOn, outdated, unconfirmedOn: null };
}

/** Whether the listing can honestly invite students to sign up or apply. */
export function canSignUp(status: AvailabilityStatus): boolean {
  return status === "open" || status === "waitlist";
}

/**
 * The sign-up button: the organization's real action when the check found sign-up
 * open, otherwise a neutral link that doesn't promise a shift.
 */
export function signupAction(
  opportunity: Opportunity,
  now: Date,
): { label: string; note: string | null; primary: boolean } {
  const { status } = availabilityView(opportunity, now);
  const { label, site, note } = opportunity.signup;
  switch (status) {
    case "open":
    case "waitlist":
      return { label, note, primary: true };
    case "full":
      return { label: `Check ${site} for openings`, note: null, primary: false };
    case "none-listed":
      return { label: `Check ${site} for new openings`, note: null, primary: false };
    case "not-yet-open":
      return { label: `View details on ${site}`, note, primary: false };
    case "unverified":
      return { label: `See what's open on ${site}`, note, primary: false };
  }
}

/** A prominent notice for listings where students can't sign up right now, or null. */
export function availabilityNotice(view: AvailabilityView, kind: Opportunity["kind"]): string | null {
  switch (view.status) {
    case "none-listed":
      return kind === "ongoing"
        ? "No shifts are currently listed on the official sign-up page. This is an ongoing program, so check again later."
        : "No openings are currently listed for this event. Check the organizer's page again later.";
    case "full":
      return "This is full: every spot was taken when we checked. Check the organizer's page in case one opens up.";
    case "not-yet-open":
      return "Sign-up isn't open yet.";
    case "waitlist":
      return "Openings are limited, so new volunteers join a waitlist.";
    default:
      return null;
  }
}
