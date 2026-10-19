import { formatDistance } from "@/lib/geo";
import { formatDateRange, formatTimeRange, isSameDay } from "@/lib/time";
import type { DatedOpportunity, Opportunity } from "@/lib/types";

/** Short location line for cards: "4 mi · Roswell", "About 6 mi · Atlanta" or "Multiple locations". */
export function locationSummary(opportunity: Opportunity, distance: number | null): string {
  if (opportunity.locationPrecision === "multiple") return "Multiple locations";
  if (distance === null) return opportunity.city;
  const approximate = opportunity.locationPrecision === "area" && distance >= 1;
  return `${approximate ? "About " : ""}${formatDistance(distance)} · ${opportunity.city}`;
}

/** Explains how precise a listing's map location is, or null for exact addresses. */
export function locationPrecisionNote(opportunity: Opportunity): string | null {
  switch (opportunity.locationPrecision) {
    case "place":
      return "Distance is measured to the venue; check the organizer's page for the exact meeting spot.";
    case "area":
      return "Approximate location (neighborhood or ZIP code), so the distance is approximate.";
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
