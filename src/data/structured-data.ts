// What the Event structured data (JSON-LD) on listing pages may say beyond a
// listing's own fields. See src/lib/seo.ts (eventJsonLd).

/** An organizer's official website, checked by hand before it's used. */
export interface OrganizerWebsite {
  /** Exactly as listings name the organizer. */
  organizer: string;
  /** The organization's own homepage (https, no path). */
  url: string;
  /** "YYYY-MM-DD" the homepage was checked. */
  verifiedAt: string;
  /** What showed it's the organization's own site. */
  evidence: string;
}

/**
 * Used as `organizer.url` ("the event host's domain URL", in Google's words). An
 * organizer that isn't here gets no URL; nothing is guessed from a listing's links.
 * Add one only after opening the homepage and confirming it's the organization's
 * own site, on the same domain as the official pages its listings were verified on.
 */
export const ORGANIZER_WEBSITES: readonly OrganizerWebsite[] = [
  {
    organizer: "Trees Atlanta",
    url: "https://www.treesatlanta.org/",
    verifiedAt: "2026-11-26",
    evidence:
      'Homepage loaded (HTTP 200) with the title "Dedicated to protecting Atlanta\'s urban forest" and names Trees Atlanta; it\'s the domain of every Trees Atlanta event page our listings were verified on (treesatlanta.org/get-involved/events/…).',
  },
  {
    organizer: "Dunwoody Nature Center",
    url: "https://dunwoodynature.org/",
    verifiedAt: "2026-11-26",
    evidence:
      'Homepage loaded (HTTP 200) with the title "Dunwoody Nature Center | Dunwoody, GA"; it\'s the domain of the volunteer page our listing was verified on (dunwoodynature.org/volunteer/).',
  },
  {
    organizer: "Keep Forsyth County Beautiful",
    url: "https://www.keepforsythcountybeautiful.org/",
    verifiedAt: "2026-11-26",
    evidence:
      'Homepage loaded (HTTP 200) with the title "Keep Forsyth County Beautiful, Cumming, GA"; it\'s the domain of the event pages our listings were verified on (keepforsythcountybeautiful.org/events/…).',
  },
  {
    organizer: "Chattahoochee Nature Center",
    url: "https://chattnaturecenter.org/",
    verifiedAt: "2026-11-26",
    evidence:
      'Homepage loaded (HTTP 200) with the title "Welcome to the Chattahoochee Nature Center in Roswell, GA"; it\'s the domain of the volunteer and event pages our listings were verified on (chattnaturecenter.org/…).',
  },
];

/** Listings that stay on the site but get no Event structured data, and why. */
export interface EventMarkupExclusion {
  organizer: string;
  /** Matched against the listing's title, so future dates of the series are covered too. */
  title: RegExp;
  reason: string;
}

export const EVENT_MARKUP_EXCLUSIONS: readonly EventMarkupExclusion[] = [
  {
    // Decided 2026-11-26. Google: "Events must be bookable to the general public."
    organizer: "Keep Forsyth County Beautiful",
    title: /^Community Action Crew\b/i,
    reason:
      "Community Action Crew is for Forsyth County high-school students, so its eligibility for Google's general-public Event feature is questionable. The listings stay on the site; only their structured data is left out.",
  },
];
