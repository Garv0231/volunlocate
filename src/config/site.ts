// Branding and app-wide settings. "VolunLocate" is a working name: change it
// here and the header, page titles, footer and storage keys all follow.
// Brand colors live in src/app/globals.css (the --brand-* variables).
export const site = {
  name: "VolunLocate",
  tagline: "Volunteer opportunities near you",
  region: "Alpharetta & North Atlanta",
  /**
   * The home page's title and description in search results and link previews.
   * Keep them accurate: openings aren't always confirmed, ages vary by listing, and
   * there are no listings in every city named, so they say "near".
   */
  searchTitle: "VolunLocate | Student Volunteer Opportunities in Alpharetta & North Atlanta",
  searchDescription:
    "Find student volunteer opportunities and community service events near Alpharetta, Roswell, Johns Creek and North Atlanta. Compare local organizations, upcoming events, age requirements and how to sign up.",
  keywords: [
    "volunteer opportunities Alpharetta",
    "student volunteer opportunities North Atlanta",
    "teen volunteering Roswell GA",
    "high school community service Johns Creek",
    "volunteer hours for students near Alpharetta",
    "volunteering for teens in Georgia",
  ],
  // Prefix for browser storage keys. Changing it resets saved favorites.
  storageKeyPrefix: "volunlocate",
  timeZone: "America/New_York",
  defaultRadiusMiles: 15,
  /**
   * The area the site serves first. Without a ZIP code, listings pinned farther than
   * `radiusMiles` from `center` (Alpharetta) are listed after the rest; nothing is hidden.
   */
  homeArea: { name: "Alpharetta", center: { lat: 34.0754, lng: -84.2941 }, radiusMiles: 15 },
  /** Results per page on the search page. */
  pageSize: 12,
} as const;
