// What the automatic checker (`npm run catalog:update`) may verify for each listing.
//
// A phrase check fetches one official page (only where robots.txt allows it) and
// looks for exact phrases. If every `details` phrase is present, the listing's
// details count as re-verified. If every `availability` phrase is present, its
// current availability status is re-confirmed. A missing phrase never changes a
// status; it becomes a manual-review item. Phrases are copied from the page as
// published and matched case- and whitespace-insensitively.
//
// Trees Atlanta event pages are checked separately (title, date and time), see
// src/lib/source-check/checks.ts.

import type { AvailabilityStatus } from "@/lib/types";

export interface PhraseCheck {
  /** Stable name used in reports. */
  name: string;
  url: string;
  listingIds: string[];
  /** Facts the listings depend on, such as ages and program names. */
  details: string[];
  /** Phrases that prove the listings' current availability status, when the page states it publicly. */
  availability?: { status: AvailabilityStatus; phrases: string[] };
}

export const PHRASE_CHECKS: PhraseCheck[] = [
  {
    name: "NFCC student volunteering page",
    url: "https://nfcchelp.org/student-volunteer-opportunities/",
    listingIds: ["nfcc-student-pantry-thrift", "nfcc-student-childcare", "nfcc-thrift-donor-door"],
    details: [
      "Students age 16 and up are welcome",
      "A waiver signed by your parents for all students under 18",
      "Sign Up to Volunteer in Childcare",
      "Sign Up to Volunteer in the Food Pantry/Thrift Shop",
      "Sign Up to Volunteer at the Thrift Donor Door",
    ],
  },
  {
    name: "ACFB volunteer page",
    url: "https://www.acfb.org/volunteer/",
    listingIds: [
      "acfb-hunger-action-center",
      "acfb-marietta-community-food-center",
      "acfb-stone-mountain-community-food-center",
    ],
    details: [
      "we take volunteers 8 and up at the majority of our ongoing volunteer projects",
      "Anyone under the age of 18 must be accompanied by an adult chaperone",
    ],
  },
  {
    name: "Furkids youth opportunities page",
    url: "https://furkids.org/volunteer/youth-opportunities",
    listingIds: ["furkids-cat-shelter-caretaker"],
    details: [
      "Cat Shelter Caretaker",
      "Children under 16 are welcome to volunteer in our cat shelter with a parent or guardian",
    ],
  },
  {
    name: "Chattahoochee Nature Center volunteer page",
    url: "https://chattnaturecenter.org/support-us/volunteer/",
    listingIds: ["chattahoochee-nature-center-volunteer"],
    details: [
      "Individual Volunteer Application",
      "a parent must complete the Volunteer Application and Volunteer Waiver for individuals under the age of 18",
    ],
  },
  {
    name: "Fulton County Library volunteer page",
    url: "https://www.fulcolibrary.org/volunteer-at-fulcolibrary/",
    listingIds: ["fulton-county-library-volunteer"],
    details: ["Volunteer projects are assigned after orientation", "Youth- download the PDF application"],
    availability: {
      status: "waitlist",
      phrases: ["there is a waitlist for most locations", "we are always accepting applications"],
    },
  },
  {
    name: "Forsyth County Public Library volunteer page",
    url: "https://forsythpl.org/volunteer/",
    listingIds: ["forsyth-library-summer-volunteen"],
    details: ["rising 9th-12th graders (at least 14 years old)"],
    availability: {
      status: "not-yet-open",
      phrases: ["The 2027 Summer VolunTEEN application process will begin in February 2027"],
    },
  },
  {
    name: "Sweep the Hooch page",
    url: "https://chattahoochee.org/sweep-the-hooch/",
    listingIds: ["sweep-the-hooch-2027"],
    details: ["Saturday, March 20, 2027"],
    availability: { status: "not-yet-open", phrases: ["Volunteer registration opens February 2027"] },
  },
];

/**
 * Why availability can't be checked automatically, by sign-up host. Every listing
 * needs either an availability phrase check above or an entry here (a test enforces it).
 */
export const MANUAL_AVAILABILITY: { host: string; reason: string }[] = [
  {
    host: "volunteerhub.com",
    reason: "VolunteerHub's robots.txt disallows automated visits to its shift calendars, which also only load in a full browser.",
  },
  {
    host: "www.treesatlanta.org",
    reason:
      "Open spots load from Trees Atlanta's Salesforce site, whose robots.txt disallows automated visits. The event page itself (title, date, time) is checked.",
  },
  {
    host: "mealsbygrace.org",
    reason:
      "mealsbygrace.org has no reachable robots.txt (every unknown address redirects to an invalid URL), so automated visits aren't assumed to be permitted.",
  },
  {
    host: "evergreen.humanitru.com",
    reason: "The application runs in Humanitru's JavaScript app; a page that loads doesn't show whether applications are being accepted.",
  },
  {
    host: "app.betterimpact.com",
    reason:
      "BetterImpact's robots.txt disallows its application pages, and lifelineanimal.org shows automated visitors an anti-bot check.",
  },
];

export function manualAvailabilityReason(signupUrl: string): string | null {
  const host = new URL(signupUrl).hostname;
  return MANUAL_AVAILABILITY.find((m) => host === m.host || host.endsWith(`.${m.host}`))?.reason ?? null;
}
