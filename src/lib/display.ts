import { formatDistance } from "@/lib/geo";
import { formatDateRange, formatTimeRange, isSameDay } from "@/lib/time";
import type { DatedOpportunity, Opportunity } from "@/lib/types";

export const APPROXIMATE_LOCATION = "Approximate location";
export const LOCATION_NOT_ANNOUNCED = "Location shared after sign-up";

/**
 * Short location line for cards: "4 mi · Roswell", "About 23 mi · Peoplestown ·
 * Approximate location", "Location shared after sign-up · Inside I-285" or
 * "Multiple locations". An unannounced site never shows a distance.
 */
export function locationSummary(opportunity: Opportunity, distance: number | null): string {
  switch (opportunity.locationPrecision) {
    case "multiple":
      return "Multiple locations";
    case "undisclosed":
      return `${LOCATION_NOT_ANNOUNCED} · ${opportunity.city}`;
    case "area": {
      const where = distance === null ? opportunity.city : `${distance >= 1 ? "About " : ""}${formatDistance(distance)} · ${opportunity.city}`;
      return `${where} · ${APPROXIMATE_LOCATION}`;
    }
    default:
      return distance === null ? opportunity.city : `${formatDistance(distance)} · ${opportunity.city}`;
  }
}

/** Explains how precise a listing's location is, or null for exact addresses. */
export function locationPrecisionNote(opportunity: Opportunity): string | null {
  switch (opportunity.locationPrecision) {
    case "place":
      return "Distance is measured to the venue; check the organizer's page for the exact meeting spot.";
    case "area":
      return `${APPROXIMATE_LOCATION}: the map point is ${opportunity.locationSource ?? "the center of the area"}, so the distance is approximate. The organizer's page has the exact spot.`;
    case "undisclosed":
      return `${opportunity.locationNote ?? "The organizer hasn't announced the site yet."} No distance is shown until the site is announced.`;
    case "multiple":
      return "Runs at several locations; choose one when you sign up.";
    default:
      return null;
  }
}

/** Date and time strings for a dated event; time is null when not yet announced. */
export function eventWhen(event: DatedOpportunity): { date: string; time: string | null; multiDay: boolean } {
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  const multiDay = end !== null && !isSameDay(start, end, event.timeZone);
  return {
    date: formatDateRange(start, event.timeConfirmed ? end : null, event.timeZone),
    time: event.timeConfirmed ? formatTimeRange(start, end, event.timeZone) : null,
    multiDay: event.timeConfirmed && multiDay,
  };
}
