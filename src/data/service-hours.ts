// Listings whose organization says, on its own page, that it can document volunteer
// hours for school (a letter, a form, or hours recorded for a club or school). Only
// what the source states: an organization missing from here may document hours too,
// so the site never says a listing doesn't. Each note is in our words, close to theirs.

import type { Opportunity } from "@/lib/types";

export interface ServiceHoursEvidence {
  /** A listing ID, or an organizer plus a title pattern for a series of events. */
  match: { id: string } | { organizer: string; title: RegExp };
  /** What the organization says, shown on the listing. */
  note: string;
  /** The page it says it on. */
  source: string;
  /** "YYYY-MM-DD" the statement was read. */
  verifiedAt: string;
}

export const SERVICE_HOURS: readonly ServiceHoursEvidence[] = [
  {
    match: { id: "keep-north-fulton-beautiful-recycling-center" },
    note: "KNFB can give you a signed letter for your school; collect it in person at the end of your volunteer day.",
    source: "https://keepnorthfultonbeautiful.org/volunteer",
    verifiedAt: "2026-11-25",
  },
  {
    match: { id: "solidarity-sandy-springs-food-pantry" },
    note: "Solidarity has a request form for school service hours and says it follows up within 48 hours.",
    source: "https://solidaritysandysprings.org/volunteer-1",
    verifiedAt: "2026-11-26",
  },
  {
    match: { id: "johns-creek-city-events-volunteer" },
    note: "The city says you can receive your volunteer hours if you need to report them for a club or school.",
    source: "https://johnscreekga.gov/community/volunteer/",
    verifiedAt: "2026-11-26",
  },
  {
    match: { organizer: "Keep Forsyth County Beautiful", title: /^Community Action Crew\b/i },
    note: "Keep Forsyth County Beautiful says high-school students can earn service hours at Community Action Crew events.",
    source: "https://www.keepforsythcountybeautiful.org/event-details/community-action-crew-anti-litter-tiktoks",
    verifiedAt: "2026-12-21",
  },
];

/** What the organization says about documenting hours for this listing, or null. */
export function serviceHoursNote(o: Pick<Opportunity, "id" | "organizer" | "title">): string | null {
  const hit = SERVICE_HOURS.find(({ match }) =>
    "id" in match ? match.id === o.id : match.organizer === o.organizer && match.title.test(o.title),
  );
  return hit?.note ?? null;
}
