import { availabilityNotice, type AvailabilityView, availabilityView, signupAction } from "@/lib/availability";
import { formatDistance, type LatLng } from "@/lib/geo";
import { eventDistance } from "@/lib/filters";
import { isCurrent } from "@/lib/opportunities";
import type { Opportunity } from "@/lib/types";

// What the event detail page shows and offers, kept separate from the layout so
// the rules can be tested without a browser.

export interface DetailNotice {
  tone: "warn" | "info";
  text: string;
}

export interface EventDetailModel {
  current: boolean;
  /** Whether to offer the organizer's sign-up link at all. */
  showSignup: boolean;
  /** The sign-up URL exactly as listed, or null when it isn't a usable https link. */
  signupHref: string | null;
  action: ReturnType<typeof signupAction>;
  availability: AvailabilityView;
  /** Shown in order near the title: cancellation, age of the listing, then availability. */
  notices: DetailNotice[];
  /** "About 14 mi from 30009", or null without a ZIP code or for multi-site programs. */
  distanceLabel: string | null;
}

/** The URL unchanged if it's a valid https link, else null. */
export function safeExternalUrl(url: string): string | null {
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

export function eventDetailModel(
  event: Opportunity,
  now: Date,
  origin: LatLng | null,
  zip: string | null,
): EventDetailModel {
  const current = isCurrent(event, now);
  const signupHref = safeExternalUrl(event.signup.url);
  // A stale ongoing listing may still be valid, so its sign-up link stays.
  const showSignup = !event.isCancelled && (current || event.kind === "ongoing") && signupHref !== null;
  const availability = availabilityView(event, now);

  const notices: DetailNotice[] = [];
  if (event.isCancelled) {
    notices.push({
      tone: "warn",
      text:
        event.kind === "event"
          ? "This event has been cancelled by the organizer. Check their site for future dates."
          : "The organizer has paused or ended this opportunity. Check their site for updates.",
    });
  }
  if (!current) {
    notices.push({
      tone: "warn",
      text:
        event.kind === "event"
          ? "This event has already happened."
          : "These details haven't been confirmed in a while and may be out of date. Check with the organizer before signing up.",
    });
  }
  if (!event.isCancelled && (current || event.kind === "ongoing") && signupHref === null) {
    notices.push({
      tone: "info",
      text: `We don't have a working sign-up link for this listing. Check ${event.organizer}'s official page for how to join.`,
    });
  }
  const notice = showSignup ? availabilityNotice(availability, event.kind) : null;
  if (notice) {
    notices.push({ tone: availability.status === "full" || availability.status === "none-listed" ? "warn" : "info", text: notice });
  }

  const distance = eventDistance(event, origin);
  const distanceLabel =
    distance !== null && zip && event.locationPrecision !== "multiple"
      ? `${distance < 1 ? "" : "About "}${formatDistance(distance)} from ${zip}`
      : null;

  return { current, showSignup, signupHref, action: signupAction(event, now), availability, notices, distanceLabel };
}
