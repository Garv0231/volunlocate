import type { CategoryId } from "@/lib/categories";

// Mirrors the planned database model so sample data can later be swapped for
// collected or organizer-submitted events without changing the UI.
// Nullable fields are ones a real source may not provide.
export interface VolunteerEvent {
  id: string;
  title: string;
  summary: string;
  description: string;
  imageUrl: string | null;
  category: CategoryId;
  tags: string[];

  // ISO 8601 timestamps with offset. endsAt is often missing from real sources.
  startsAt: string;
  endsAt: string | null;
  timeZone: string;

  organizer: string;
  venueName: string | null;
  address: string | null;
  city: string;
  zip: string | null;
  lat: number | null;
  lng: number | null;

  // Unknown ages stay null and are shown as "Age requirement not listed".
  minAge: number | null;
  maxAge: number | null;
  ageNote: string | null;

  signupUrl: string;
  sourceUrl: string | null;
  collectionMethod: "sample" | "collected" | "submitted";
  isCancelled: boolean;
}
