// Synthetic listings for tests. Tests use these rather than real catalog entries
// where a listing's date matters, so removing an ended event from the catalog
// doesn't break them.
import type { DatedOpportunity, OngoingOpportunity } from "@/lib/types";

const NY = "America/New_York";

// Fields shared by both kinds of listing.
export const BASE = {
  id: "e1",
  title: "Creek Cleanup",
  summary: "Pick up litter",
  description: "",
  image: null,
  category: "environment",
  tags: [],
  timeZone: NY,
  organizer: "Trail Friends",
  venueName: null,
  address: null,
  city: "Roswell",
  zip: "30075",
  lat: 34.0527,
  lng: -84.3916,
  minAge: null,
  maxAge: null,
  ageNote: null,
  locationPrecision: "address",
  recommendedMinAge: null,
  guardianRequiredUnder: null,
  signup: { url: "https://www.treesatlanta.org/get-involved/events/x", label: "Register", site: "Trees Atlanta", note: null },
  availability: { status: "open", checkedAt: "2026-10-19", detail: "The event page showed open spots." },
  sourceUrl: "https://www.treesatlanta.org/get-involved/events/x",
  collectionMethod: "curated",
  isCancelled: false,
  lastVerifiedAt: null,
} satisfies Omit<DatedOpportunity, "kind" | "startsAt" | "endsAt" | "timeConfirmed">;

export function makeEvent(overrides: Partial<DatedOpportunity> = {}): DatedOpportunity {
  return {
    ...BASE,
    kind: "event",
    startsAt: "2026-10-24T13:00:00.000Z",
    endsAt: "2026-10-24T15:00:00.000Z",
    timeConfirmed: true,
    ...overrides,
  };
}

export function makeOngoing(overrides: Partial<OngoingOpportunity> = {}): OngoingOpportunity {
  return {
    ...BASE,
    kind: "ongoing",
    id: "o1",
    title: "Pantry Shelf Stocker",
    schedule: "Weekly shifts, Tuesday–Saturday mornings",
    ...overrides,
  };
}
