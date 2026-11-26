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

import type { RobotsException } from "@/lib/source-check/fetcher";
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
    name: "Solidarity Sandy Springs volunteer page",
    url: "https://solidaritysandysprings.org/volunteer-1",
    listingIds: ["solidarity-sandy-springs-food-pantry"],
    details: [
      "Students between the ages of 6 and 14 are welcome to serve with a parent",
      "High school students aged 15 years and older are welcome to sign up and serve on their own",
      "6315 Roswell Road",
    ],
  },
  {
    name: "Forsyth County Public Library volunteer program",
    url: "https://forsythpl.org/volunteer/",
    listingIds: ["forsyth-library-volunteer"],
    details: ["Open to anyone 16 and older"],
  },
  {
    name: "Forsyth County Parks volunteer page",
    url: "https://www.forsythco.com/government/departments/parks-recreation/volunteer-serve/",
    listingIds: ["forsyth-parks-sawnee-stewards", "forsyth-parks-program-buddy"],
    details: ["Sawnee Stewards Program", "Therapeutic Recreation Program Buddy"],
    availability: { status: "open", phrases: ["Volunteer Interest Form"] },
  },
  {
    name: "Johns Creek volunteer page",
    url: "https://johnscreekga.gov/community/volunteer/",
    listingIds: ["johns-creek-city-events-volunteer"],
    details: [
      "Create a Rec1 account to sign up for a volunteer time slot",
      "You can receive your volunteer hours if you need to report them for a club or school",
    ],
  },
  {
    name: "Wellstar North Fulton VolunTEEN page",
    url: "https://www.wellstar.org/community/volunteer/north-fulton-hospital-volunteens",
    listingIds: ["wellstar-north-fulton-volunteen"],
    details: [
      "volunteer opportunities for high school students aged 16-18",
      "We accept applications for the summer session",
      "school counselor recommendation form",
    ],
  },
  {
    name: "The Place new volunteers page",
    url: "https://www.theplacega.org/new-volunteers",
    listingIds: ["the-place-mobile-food-pantry"],
    details: [
      "Minimum age to volunteer on-site at our mobile food pantries is 14 years old",
      "Volunteer Opportunity Signup",
    ],
  },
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
    url: "https://furkids.org/volunteer/youth-opportunities/",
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
  {
    name: "Dunwoody Nature Center volunteer page",
    url: "https://dunwoodynature.org/volunteer/",
    listingIds: ["dunwoody-nature-center-second-saturday-2026-12-12"],
    details: [
      "second Saturday of each month from 9–11am",
      "All ages are welcome, though children must be accompanied by an adult",
      "5343 Roberts Dr",
    ],
  },
  {
    name: "Keep North Fulton Beautiful volunteer page",
    url: "https://keepnorthfultonbeautiful.org/volunteer",
    listingIds: ["keep-north-fulton-beautiful-recycling-center"],
    details: [
      "Pitch in at the Recycling Center",
      "Volunteers 16-17 of age must have a guardian co-sign a liability waiver",
      "Volunteers 16 and under must also have a chaperone 21+ years old present",
      "MONDAY-SATURDAY: 9AM-5PM",
      "470 Morgan Falls Road",
    ],
  },
  {
    name: "Foster Care Support Foundation volunteer page",
    url: "https://www.fostercares.org/volunteer",
    listingIds: ["foster-care-support-foundation-volunteer"],
    details: [
      "Volunteers under age 16 must be accompanied by an adult chaperone",
      "Volunteers under age 18 must have a waiver form signed by a parent/guardian",
      "115 Mansell Place",
    ],
  },
];

/**
 * Listings whose official page can't be checked automatically, so their details
 * (ages, requirements) are re-checked by hand, and why. Shown in the run report.
 */
export const MANUAL_DETAILS: { listingId: string; reason: string }[] = [
  {
    // Was a phrase check of https://focus-ga.org/getinvolved/volunteer/ for "Volunteers
    // must be at least 14 years old" and "Age 18 and older will need to complete a
    // background check". Check those by hand in a browser. Moved here 2026-11-08.
    listingId: "focus-volunteer",
    reason:
      "focus-ga.org refuses the checker's requests (HTTP 403 on every daily run since at least 2026-10-26), so its ages and requirements are checked by hand in a browser.",
  },
];

/**
 * Why availability can't be checked automatically, by sign-up host. Every listing
 * needs either an availability phrase check above or an entry here (a test enforces it).
 */
export const MANUAL_AVAILABILITY: { host: string; reason: string }[] = [
  {
    host: "app.initlive.com",
    reason: "Solidarity Sandy Springs lists shifts in its Bloomerang Volunteer (InitLive) portal, a JavaScript app that requires an account.",
  },
  {
    host: "forsythpl.org",
    reason: "The library's general volunteer openings load in a widget on its volunteer page that doesn't render without a browser.",
  },
  {
    host: "secure.rec1.com",
    reason: "Rec1 catalogs (Johns Creek's volunteer time slots) only work in a browser, so open slots can't be read automatically.",
  },
  {
    host: "www.wellstar.org",
    reason:
      "The VolunTEEN application window is announced on Wellstar North Fulton's general volunteer page, not on the program page the listing is checked against, so its status is re-checked by hand.",
  },
  {
    host: "volunteer.theplacega.org",
    reason:
      "The Place's public volunteer page doesn't say whether mobile-pantry shifts are open, and applications go through its sign-up site, so openings aren't confirmed automatically.",
  },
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
    host: "evergreen.humanitru.com",
    reason: "The application runs in Humanitru's JavaScript app; a page that loads doesn't show whether applications are being accepted.",
  },
  {
    host: "dunwoodynature.app.neoncrm.com",
    reason: "Dates and open spots load with JavaScript in Dunwoody Nature Center's sign-up form, which needs a full browser.",
  },
  {
    host: "www.fostercares.org",
    reason: "Volunteers request a time through a form; the foundation doesn't publish open shifts.",
  },
  {
    host: "focus-ga.my.site.com",
    reason: "FOCUS lists opportunities only inside its volunteer portal after you log in.",
  },
  {
    host: "keepnorthfultonbeautiful.org",
    reason: "Volunteers register with a form and come during opening hours; KNFB doesn't publish open shifts.",
  },
  {
    host: "chattnaturecenter.org",
    reason: "Sign-up for Nature Center workdays is by email, with a limited number of places, so openings aren't published anywhere to check.",
  },
  {
    host: "www.keepforsythcountybeautiful.org",
    reason: "RSVPs are taken in a form that loads with JavaScript on the event page; the page data doesn't say in a documented way whether places are left.",
  },
  {
    // Discovered cleanups link their own event page for sign-up; the form it links to
    // is on chattahoochee.wufoo.com, whose robots.txt is "Disallow: /" (2026-11-24).
    host: "chattahoochee.org",
    reason:
      "Registration is on Chattahoochee Riverkeeper's Wufoo form, linked from each cleanup's page; Wufoo's robots.txt disallows automated visits, so whether places are left isn't checked.",
  },
  {
    host: "app.betterimpact.com",
    reason:
      "BetterImpact's application form asks automated tools not to index or process it (a noindex, nofollow, noai robots tag), and lifelineanimal.org shows automated visitors an anti-bot check.",
  },
];

export function manualAvailabilityReason(signupUrl: string): string | null {
  const host = new URL(signupUrl).hostname;
  return MANUAL_AVAILABILITY.find((m) => host === m.host || host.endsWith(`.${m.host}`))?.reason ?? null;
}

// ---------------------------------------------------------------------------
// Meals by Grace: source-specific robots.txt exception and calendar check
// ---------------------------------------------------------------------------
//
// Investigation, checked 2026-10-21 (one-off manual requests):
// - https://mealsbygrace.org/robots.txt and http://mealsbygrace.org/robots.txt both
//   return HTTP 302 with `Location: http://` (an invalid URL). A made-up path
//   (/zz-not-a-page-123) returns the identical 302, so this is the site's generic
//   "page not found" handling: the site has no robots.txt file. RFC 9309 lets
//   crawlers access a site whose robots.txt doesn't exist; our general policy
//   treats any robots.txt failure as "don't crawl", which is right for outages
//   but not for a file that simply doesn't exist.
// - Calendar.aspx and Volunteer.aspx return 200 with no robots meta tag and no
//   X-Robots-Tag header. No login is needed to view the calendar.
// - Terms of Service (Terms.aspx) cover support requests and refunds only and
//   say nothing about automated access; the Privacy Policy covers cookies and
//   the site's own logs. The footer says "All Rights Reserved" (about copying
//   content; we copy none: only counts of open/full shifts are recorded).
// - https://www.mealsbygrace.org fails its TLS handshake and is never used.
//
// So the general policy stays unchanged, and this one exception allows exactly
// one path, only while robots.txt fails in exactly this way. If Meals by Grace
// publishes a readable robots.txt, it is obeyed instead. The calendar is
// requested at most once per daily run. Re-investigate if the behavior changes.

export const ROBOTS_EXCEPTIONS: (RobotsException & { checkedOn: string; evidence: string })[] = [
  {
    origin: "https://mealsbygrace.org",
    appliesWhen: "invalid-redirect",
    allowPaths: ["/Calendar.aspx"],
    checkedOn: "2026-10-21",
    evidence:
      "robots.txt and any unknown path return the same 302 to the invalid URL http://, so no robots.txt exists; no robots meta tags or X-Robots-Tag; Terms of Service and Privacy Policy say nothing about automated access.",
  },
];

/**
 * Which shifts on the Meals by Grace calendar belong to which listing. Shift names
 * are matched exactly; shifts that match no listing are ignored. An entry the parser
 * can't read is skipped unless its text matches `mentions`: then it might be one of
 * the listing's shifts, and the listing's result is inconclusive.
 *
 * `shift` is the wording students see, and must claim no more than the evidence:
 * "open" means at least one upcoming shift of any matching kind took registrations,
 * not that every kind did. `shifts` is for the maintainers' report.
 */
export const MEALS_BY_GRACE_CALENDAR = {
  url: "https://mealsbygrace.org/Calendar.aspx",
  listings: [
    {
      listingId: "meals-by-grace-sunday-delivery",
      shift: "Sunday Service shift",
      shifts: "Sunday Service shifts",
      // "Sunday Service - 10/25/2026", "Sunday Service - Kids in the Kitchen - 10/04/2026"
      names: /^sunday service( - .+)?$/,
      mentions: /\bsunday\b/,
    },
    {
      listingId: "meals-by-grace-pantry",
      shift: "pantry shift",
      shifts: "pantry shifts (Pantry Service, Stock Pantry, Pantry Prep)",
      names: /^(pantry service am|pantry service pm|stock pantry|pantry prep)$/,
      mentions: /\bpantry\b/,
    },
  ],
};
