import type { Opportunity } from "@/lib/types";

// Directions links, built only from a destination we've verified. Google Maps and
// Apple Maps both take a destination in the URL (no API key, nothing to install),
// and route from the visitor's own location, so their travel times are real.

export interface Directions {
  /** What the links go to, e.g. "5343 Roberts Dr, Dunwoody, GA 30338" or "Grant Park". */
  destination: string;
  google: string;
  apple: string;
}

/**
 * Directions for a listing, or null when we don't know where to send someone.
 * - A street address the organizer publishes is a precise destination, even when
 *   the listing's map point is only a ZIP code's center (the address is what's
 *   verified, not the point).
 * - A named venue without an address uses its hand-checked coordinates.
 * - Approximate areas (a neighborhood or city center), sites announced after
 *   sign-up, and multi-site programs get no directions: there's no single verified
 *   place to route to.
 */
export function directionsFor(o: Opportunity): Directions | null {
  if (o.locationPrecision === "undisclosed" || o.locationPrecision === "multiple") return null;
  let destination: string;
  let query: string;
  if (o.address?.trim()) {
    destination = o.address.trim();
    query = destination;
  } else if (o.locationPrecision === "place" && o.lat !== null && o.lng !== null) {
    destination = o.venueName ?? o.city;
    query = `${o.lat},${o.lng}`;
  } else {
    return null;
  }
  const q = encodeURIComponent(query);
  return {
    destination,
    google: `https://www.google.com/maps/dir/?api=1&destination=${q}`,
    apple: `https://maps.apple.com/?daddr=${q}`,
  };
}
