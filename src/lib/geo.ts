export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_MILES = 3958.8;

/** Straight-line (great-circle) distance in miles using the haversine formula. */
export function distanceMiles(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

// Rounded to whole miles: a ZIP center point is only accurate to a mile or two.
export function formatDistance(miles: number): string {
  if (miles < 1) return "Under 1 mi";
  return `${Math.round(miles)} mi`;
}

/** Returns the 5-digit ZIP from input like "30009" or "30009-1234", or null. */
export function normalizeZip(input: string): string | null {
  const match = input.trim().match(/^(\d{5})(?:-\d{4})?$/);
  return match ? match[1] : null;
}
