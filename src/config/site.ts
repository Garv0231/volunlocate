// Branding and app-wide settings. "VolunLocate" is a working name: change it
// here and the header, page titles, footer and storage keys all follow.
// Brand colors live in src/app/globals.css (the --brand-* variables).
export const site = {
  name: "VolunLocate",
  tagline: "Volunteer opportunities near you",
  description:
    "Find youth-friendly volunteer opportunities near your ZIP code in Alpharetta and North Atlanta.",
  region: "Alpharetta & North Atlanta",
  // Prefix for browser storage keys. Changing it resets saved favorites.
  storageKeyPrefix: "volunlocate",
  timeZone: "America/New_York",
  defaultRadiusMiles: 15,
  // True while every event is a fictional sample: pages are marked noindex and
  // titles and link previews say "(Sample)". Set to false once real data ships.
  samplePreview: true,
} as const;
