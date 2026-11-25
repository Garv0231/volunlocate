import { availabilityNotice, type AvailabilityView, availabilityView, signupAction } from "@/lib/availability";
import { type Directions, directionsFor } from "@/lib/directions";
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
  /** "About 14 mi straight-line from ZIP 30009", or null without a ZIP code or for multi-site programs. */
  distanceLabel: string | null;
  /** What the distance measures, shown under it, or null when there's no distance. */
  distanceNote: string | null;
  /** Google Maps and Apple Maps links to a verified destination, or null (see directionsFor). */
  directions: Directions | null;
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

  // Distances are straight lines from the center of the student's ZIP code, so they
  // say so: a tester read them as driving distances, which are usually longer.
  const distance = eventDistance(event, origin);
  const shown = distance !== null && zip && event.locationPrecision !== "multiple";
  const distanceLabel = shown ? `${distance < 1 ? "" : "About "}${formatDistance(distance)} straight-line from ZIP ${zip}` : null;
  const distanceNote = shown
    ? `Measured in a straight line from the center of ZIP ${zip}, so the driving distance is usually longer.`
    : null;

  return {
    current,
    showSignup,
    signupHref,
    action: signupAction(event, now),
    availability,
    notices,
    distanceLabel,
    distanceNote,
    // Only for listings that are still on; an ended event needs no route.
    directions: current || event.kind === "ongoing" ? directionsFor(event) : null,
  };
}
