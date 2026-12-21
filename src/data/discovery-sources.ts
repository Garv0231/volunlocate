// Where automatic discovery looks for opportunities that aren't in the catalog
// yet (`npm run catalog:discover`), and how a find is turned into a listing.
//
// Adding a source:
// 1. Confirm by hand that the page is the organization's own, that its robots.txt
//    allows fetching it, and which extractor fits (see src/lib/discovery/extract/).
// 2. Add an entry to SOURCES. Start with `mode: "review-only"`: everything it
//    finds is reported for a person to look at, and nothing is proposed.
// 3. Write `listing()` for the kinds of opportunity you've verified. It must only
//    state facts the source (or the organization's policy page) states, in our own
//    words. Return a string to send a kind you haven't verified to manual review.
// 4. Add any places it names to the source's own `places`, with coordinates you've
//    checked. They're matched only against that source's finds. A neighborhood or
//    town with no exact spot goes in `areas`, and only with the center of its
//    official boundary (see Area). A site the organizer announces only after sign-up
//    is described with `unannounced`, and never gets coordinates.
// 5. Add a fixture and a test (tests/discovery.test.ts), then switch to "propose".
//
// Nothing here is published directly. Proposals go into src/data/collected.json
// through a pull request that a person reviews and merges.

import type { Candidate } from "@/lib/discovery/types";
import type { CategoryId } from "@/lib/categories";
import type { Opportunity } from "@/lib/types";

export const DISCOVERY_TIME_ZONE = "America/New_York";

/** Alpharetta city center; candidates farther than a source's `maxMiles` are out of area. */
export const REGION_CENTER = { lat: 34.0754, lng: -84.2941 };

export interface Place {
  /** Names the place goes by on source pages, compared without case or punctuation. */
  names: string[];
  venueName: string;
  address: string | null;
  city: string;
  zip: string | null;
  lat: number;
  lng: number;
  precision: "address" | "place";
}

/**
 * A neighborhood, town or ZIP code a source names instead of an exact spot. Its
 * coordinates are the center of the area's officially published boundary (city
 * neighborhood boundaries, city limits, ZIP code areas), never a map label, a
 * geocoder's best match or a guess, and a person confirms each one. Listings get
 * the "area" tier: shown as an approximate location with `source` explaining it.
 */
export interface Area {
  /** Names the area goes by on source pages, compared like place names. */
  names: string[];
  /** The listing's location line, e.g. "Peoplestown, Atlanta". */
  label: string;
  lat: number;
  lng: number;
  /** Shown to visitors: whose boundary this is the center of, e.g. "the center of the City of Atlanta's official Peoplestown neighborhood boundary". */
  source: string;
}

/**
 * A source whose organizer announces the site only to registered volunteers. A
 * find with no location gets the "undisclosed" tier (no coordinates, no distance)
 * only when its own page says both things below; otherwise it goes to review.
 */
export interface UnannouncedSite {
  /** The page's statement that the site is shared later, e.g. "The exact address will be provided to registered volunteers". */
  statement: RegExp;
  /** The page's statement of the general area, e.g. "generally the cleanup is ITP". */
  region: RegExp;
  /** The listing's location line, from the region statement, e.g. "Usually inside I-285". */
  city: string;
  /** Shown to visitors: what the organizer says, in our words. */
  note: string;
}

/**
 * Places Trees Atlanta's calendar names without an address, with coordinates
 * checked by hand (the same ones the curated catalog uses). A candidate at a place
 * that isn't here goes to manual review instead of getting a guessed location.
 * Only Trees Atlanta's finds are matched against these: another organization's
 * "Legacy Park" may be a different park.
 */
export const TREES_ATLANTA_PLACES: Place[] = [
  { names: ["Candler Park"], venueName: "Candler Park", address: null, city: "Atlanta", zip: null, lat: 33.76839, lng: -84.33768, precision: "place" },
  { names: ["Underwood Hills Park", "Underwood Hills"], venueName: "Underwood Hills Park", address: null, city: "Atlanta", zip: null, lat: 33.80594, lng: -84.41632, precision: "place" },
  { names: ["Grant Park"], venueName: "Grant Park", address: null, city: "Atlanta", zip: null, lat: 33.73586, lng: -84.37093, precision: "place" },
  { names: ["Morningside Nature Preserve"], venueName: "Morningside Nature Preserve", address: null, city: "Atlanta", zip: null, lat: 33.80543, lng: -84.35693, precision: "place" },
  { names: ["Loring Heights", "Loring Heights Park"], venueName: "Loring Heights Park", address: null, city: "Atlanta", zip: null, lat: 33.79867, lng: -84.39817, precision: "place" },
  { names: ["Atlanta Memorial Park"], venueName: "Atlanta Memorial Park", address: null, city: "Atlanta", zip: null, lat: 33.81288, lng: -84.40187, precision: "place" },
  // Checked 2026-11-24 against OpenStreetMap, and against the area Trees Atlanta
  // names for each: Lake Claire, Brookview Heights, East Point, Decatur, East
  // Atlanta and Candler Park. OpenStreetMap calls AD Williams Park "Williams Park"
  // (beside A D Williams Elementary) and Connally Family Cemetery "Connally Cemetery".
  { names: ["Lake Claire Park"], venueName: "Lake Claire Park", address: null, city: "Atlanta", zip: null, lat: 33.76603, lng: -84.32628, precision: "place" },
  { names: ["AD Williams Park", "A.D. Williams Park"], venueName: "AD Williams Park", address: null, city: "Atlanta", zip: null, lat: 33.78667, lng: -84.47735, precision: "place" },
  { names: ["Connally Family Cemetery", "Connally Cemetery"], venueName: "Connally Family Cemetery", address: null, city: "East Point", zip: null, lat: 33.69255, lng: -84.46332, precision: "place" },
  { names: ["Legacy Park"], venueName: "Legacy Park", address: null, city: "Decatur", zip: null, lat: 33.76785, lng: -84.27961, precision: "place" },
  { names: ["Brownwood Park"], venueName: "Brownwood Park", address: null, city: "Atlanta", zip: null, lat: 33.73762, lng: -84.34692, precision: "place" },
  { names: ["Goldsboro Park"], venueName: "Goldsboro Park", address: null, city: "Atlanta", zip: null, lat: 33.77038, lng: -84.34326, precision: "place" },
];

/** The parts of a listing that are written, not extracted. */
export interface ListingDraft {
  /** Replaces the source's title when it needs tidying. */
  title?: string;
  summary: string;
  description: string;
  category: CategoryId;
  tags: string[];
  ageNote: string | null;
  /** Organization-wide age rules from its policy page; the candidate's own stated ages win. */
  ages?: Partial<Pick<Opportunity, "minAge" | "recommendedMinAge" | "guardianRequiredUnder" | "childrenNeedAdult">>;
  signup: { label: string; site: string; note: string };
  /** Why openings can't be confirmed automatically, in plain words for students. */
  availabilityDetail: string;
  /**
   * Credit for the source's own photo, if it may be shown. The alt text must
   * describe where the photo is from, not what's in it: nobody has looked at a
   * photo that was found automatically.
   */
  image?: { alt: string; credit: string };
}

export interface DiscoverySource {
  id: string;
  /** For reports, e.g. "Trees Atlanta events calendar". */
  name: string;
  /** The organization every opportunity on this page belongs to. */
  organizer: string;
  url: string;
  extractor: "trees-atlanta-calendar" | "jsonld-events" | "wix-events";
  /** How many pages of the listing to read, at most. */
  maxPages: number;
  /**
   * Read each relevant event's own page for its full list of dates (sites whose
   * listing only reaches a couple of weeks ahead). At most `max` pages per run.
   */
  detail?:
    | { extractor: "mec-event-page"; max: number }
    /**
     * The event's own page adds its full description to the listing's (when the
     * listing cuts it short): the text of the element with class `contentClass`,
     * up to `endMarker`. Its <h1> must be the event's title.
     */
    | { extractor: "event-page-text"; max: number; contentClass: string; endMarker: string };
  /** Hosts an opportunity's page and sign-up link may be on. Anything else is refused. */
  allowedHosts: string[];
  /** What marks a candidate as a volunteer opportunity, tested against its title and description. */
  include: RegExp;
  exclude?: RegExp;
  /** Only Saturdays and Sundays: weekday projects clash with school hours. */
  weekendsOnly?: boolean;
  /** Farthest from REGION_CENTER a candidate may be. */
  maxMiles: number;
  /** Used when every opportunity from this source is at one address. */
  fixedLocation?: Place;
  /**
   * Places this source names without coordinates, checked by hand. Only this
   * source's finds are matched against them, so the same name on another
   * organization's page never gets these coordinates. Without a match (or without
   * this list), a find with no coordinates of its own goes to manual review.
   */
  places?: Place[];
  /** Areas this source names instead of an exact spot (see Area). Only this source's finds use them. */
  areas?: Area[];
  /** How this source's organizer says it announces sites after sign-up (see UnannouncedSite). */
  unannounced?: UnannouncedSite;
  /** How the first part of a listing's ID is formed, e.g. "trees-atlanta". */
  idPrefix: string;
  /** "propose": valid finds may be proposed as listings. "review-only": they're only reported. */
  mode: "propose" | "review-only";
  /** Whether the event's own page is where to sign up when the source links no form. */
  signupOnEventPage: boolean;
  /**
   * Writes the listing for a validated candidate, or returns why it can't be
   * written automatically (an opportunity of a kind nobody has verified yet).
   */
  listing(candidate: Candidate, placeName: string): ListingDraft | string;
}

/**
 * Neighborhoods Trees Atlanta names instead of a park (street plantings, or a site
 * like Frazer Forest under its neighborhood's name), as approximate areas.
 *
 * Source: the City of Atlanta Department of City Planning's official "Neighborhood"
 * layer, https://gis.atlantaga.gov/dpcd/rest/services/AdministrativeArea/GeopoliticalArea/FeatureServer/1
 * (queried 2026-11-24 by exact NAME, outSR 4326; the server has no robots.txt). Each
 * center is the polygon's area-weighted centroid, computed on a locally scaled
 * projection. Checks: every center lies inside its polygon; the computed areas match
 * the layer's own geometry area (Peoplestown 0.53, Vine City 0.51, Oakland City 0.99,
 * East Atlanta 1.61, Lake Claire 0.49 sq mi; East Atlanta's stale SQMILES attribute
 * says 1.46, but its Shape__Area of 44,804,306 sq ft is 1.61). Each neighborhood is
 * about 0.5–1.6 sq mi, so a site is within roughly a mile of its center.
 *
 * Agnes Scott Greenspace is matched by its own name only, never by Trees Atlanta's
 * "Decatur" label: that label may also mean the much larger area with Decatur mailing
 * addresses. Agnes Scott College says the greenspace is "the southern, undeveloped and
 * open area of campus" (agnesscott.edu/arboretum/projects-programs.html) and that the
 * college "sits on 100 acres within the City of Decatur" (agnesscott.edu/arboretum,
 * both read 2026-11-24). Its center is the US Census Bureau's published centroid of
 * the City of Decatur's official boundary (TIGERweb Incorporated Places, GEOID
 * 1322052, 4.61 sq mi of land), which matches the polygon's computed centroid. The
 * city is larger than these neighborhoods, so the site may be a mile or so away.
 */
export const TREES_ATLANTA_AREAS: Area[] = [
  { names: ["Peoplestown"], label: "Peoplestown, Atlanta", lat: 33.72687, lng: -84.38664, source: "the center of the City of Atlanta's official Peoplestown neighborhood boundary" },
  { names: ["Vine City"], label: "Vine City, Atlanta", lat: 33.75907, lng: -84.41014, source: "the center of the City of Atlanta's official Vine City neighborhood boundary" },
  { names: ["Oakland City"], label: "Oakland City, Atlanta", lat: 33.7255, lng: -84.42675, source: "the center of the City of Atlanta's official Oakland City neighborhood boundary" },
  { names: ["East Atlanta"], label: "East Atlanta, Atlanta", lat: 33.73447, lng: -84.33616, source: "the center of the City of Atlanta's official East Atlanta neighborhood boundary" },
  { names: ["Lake Claire"], label: "Lake Claire, Atlanta", lat: 33.76532, lng: -84.32651, source: "the center of the City of Atlanta's official Lake Claire neighborhood boundary" },
  {
    names: ["Agnes Scott Greenspace"],
    label: "Agnes Scott Greenspace, Decatur",
    lat: 33.77102,
    lng: -84.29621,
    source: "the center of the City of Decatur's official boundary (the greenspace is on the south side of Agnes Scott College's campus in Decatur)",
  },
];

const RIVERKEEPER_YOUTH =
  /Youth between the ages of 10 \(minimum age\) and 16 must have a Parent\/Guardian onsite under their supervision the duration of the cleanup\./i;

const TREES_ATLANTA_AGES =
  "Volunteers under 16 must come with a parent or guardian. Ages 16–17 may attend without one if they bring a waiver signed by a parent or guardian. Trees Atlanta lists the recommended ages for each project on its event page.";
const TREES_ATLANTA_AVAILABILITY =
  "Open spots are shown in Trees Atlanta's sign-up system, which we can't check automatically, so we haven't confirmed whether any are left. The event page shows the current number.";

/** Kinds of Trees Atlanta project we've verified, by the first words of the title. */
const TREES_ATLANTA_PROJECTS: { match: RegExp; tag: string; summary: (where: string) => string; about: string; recommended12: boolean }[] = [
  {
    match: /^tree pruning\b/i,
    tag: "Tree pruning",
    summary: (where) => `Help prune young trees ${where} with Trees Atlanta.`,
    about: "Volunteers prune young trees so they grow with good structure.",
    recommended12: false,
  },
  {
    match: /^tree planting\b/i,
    tag: "Tree planting",
    summary: (where) => `Plant new trees ${where} with Trees Atlanta.`,
    about: "Trees Atlanta says tree planting can be physically challenging, and that volunteers under 16 need a lot of help from adults to dig the holes.",
    recommended12: false,
  },
  {
    match: /^forest restoration\b/i,
    tag: "Forest restoration",
    summary: (where) => `Help restore the forest ${where} with Trees Atlanta.`,
    about: "Trees Atlanta says most of its forest restoration projects are best for ages 12 and up.",
    recommended12: true,
  },
  {
    match: /^tree care\b/i,
    tag: "Tree care",
    summary: (where) => `Help care for young trees ${where} with Trees Atlanta.`,
    about: "Trees Atlanta says most of its tree care projects are best for ages 12 and up.",
    recommended12: true,
  },
];

export const SOURCES: DiscoverySource[] = [
  {
    id: "trees-atlanta-calendar",
    name: "Trees Atlanta events calendar",
    organizer: "Trees Atlanta",
    url: "https://www.treesatlanta.org/get-involved/events/",
    extractor: "trees-atlanta-calendar",
    maxPages: 3,
    allowedHosts: ["www.treesatlanta.org"],
    // The calendar marks volunteer projects with its own category.
    include: /\bcategories: [^.]*\bvolunteer\b/i,
    weekendsOnly: true,
    maxMiles: 32,
    places: TREES_ATLANTA_PLACES,
    areas: TREES_ATLANTA_AREAS,
    idPrefix: "trees-atlanta",
    mode: "propose",
    signupOnEventPage: true,
    listing(c, placeName) {
      const project = TREES_ATLANTA_PROJECTS.find((p) => p.match.test(c.title));
      if (!project) return `"${c.title.split(/\s+(?:in|at)\s+/i)[0]}" is a kind of Trees Atlanta project nobody has verified yet`;
      const where = /^(?:the\s)/i.test(placeName) ? `at ${placeName}` : `in ${placeName}`;
      return {
        summary: project.summary(where),
        description: `${c.title} is a volunteer project on Trees Atlanta's events calendar. ${project.about} The meeting spot and what to bring are on the event page.`,
        category: "environment",
        tags: ["Outdoors", project.tag],
        ageNote: TREES_ATLANTA_AGES,
        ages: { guardianRequiredUnder: 16, ...(project.recommended12 ? { recommendedMinAge: 12 } : {}) },
        signup: {
          label: "Register on Trees Atlanta",
          site: "Trees Atlanta",
          note: "Sign up on this event's Trees Atlanta page with a Trees Atlanta volunteer account. The page has the meeting spot and any last-minute changes.",
        },
        availabilityDetail: TREES_ATLANTA_AVAILABILITY,
        image: { alt: "Trees Atlanta's photo for this project", credit: "Trees Atlanta" },
      };
    },
  },
  {
    id: "chattahoochee-nature-center-events",
    name: "Chattahoochee Nature Center events",
    organizer: "Chattahoochee Nature Center",
    url: "https://chattnaturecenter.org/events/",
    extractor: "jsonld-events",
    maxPages: 3,
    detail: { extractor: "mec-event-page", max: 4 },
    allowedHosts: ["chattnaturecenter.org"],
    // The calendar is mostly exhibits and paid programs; volunteer workdays say so.
    include: /\b(volunteers?|habitat restoration|work ?day|clean-?up|invasive)\b/i,
    // Orientations introduce the volunteer program; they aren't service projects.
    exclude: /\b(orientation|camp|rental|birthday|exhibit|scout)\b/i,
    maxMiles: 32,
    fixedLocation: {
      names: ["Chattahoochee Nature Center"],
      venueName: "Chattahoochee Nature Center",
      address: "9135 Willeo Rd, Roswell, GA 30075",
      city: "Roswell",
      zip: "30075",
      lat: 34.0046,
      lng: -84.38101,
      precision: "place",
    },
    idPrefix: "chattahoochee-nature-center",
    mode: "propose",
    signupOnEventPage: true,
    listing(c) {
      if (!/^habitat restoration\b/i.test(c.title)) return `"${c.title}" is a kind of Nature Center event nobody has verified yet`;
      return {
        title: "Habitat Restoration Workday",
        summary: "Remove invasive plants and help native habitats recover at the Chattahoochee Nature Center.",
        description:
          "A volunteer workday at the Chattahoochee Nature Center in Roswell. Volunteers work alongside staff to remove invasive plants and make room for native plants and wildlife. The Nature Center describes it as active, hands-on work, with no experience or tools needed; wear sturdy shoes and bring gloves if you have them.",
        category: "environment",
        tags: ["Outdoors", "Nature", "Habitat restoration"],
        ageNote:
          c.minAge !== null && c.guardianRequiredUnder !== null
            ? `The Nature Center says this workday is for ages ${c.minAge} and up, and volunteers younger than ${c.guardianRequiredUnder} must take part with adult supervision.`
            : "Check the event page for the Nature Center's age rules for this workday.",
        signup: {
          label: "See how to sign up",
          site: "the Nature Center's event page",
          note: "Sign-up is by email to the Nature Center's Volunteer Specialist. The event page has the address, and says how many people each workday is limited to.",
        },
        availabilityDetail:
          "Sign-up is by email and each workday has a limited number of places, so we can't confirm whether this date still has room. The Nature Center says to pick another date if yours is full.",
      };
    },
  },
  {
    id: "keep-forsyth-county-beautiful-events",
    name: "Keep Forsyth County Beautiful events",
    organizer: "Keep Forsyth County Beautiful",
    url: "https://www.keepforsythcountybeautiful.org/event-list",
    extractor: "wix-events",
    maxPages: 1,
    allowedHosts: ["www.keepforsythcountybeautiful.org"],
    include: /\b(clean ?-?up|litter|community action crew|recycl|volunteers?|adopt)\b/i,
    maxMiles: 32,
    idPrefix: "keep-forsyth-county-beautiful",
    mode: "propose",
    signupOnEventPage: true,
    listing(c, placeName) {
      if (!/\bcommunity action crew\b/i.test(c.title)) return `"${c.title}" is a kind of Keep Forsyth County Beautiful event nobody has verified yet`;
      // Community Action Crew also runs other activities (e.g. "Anti-Litter TikToks"
      // at a library). Only a session its own title calls a cleanup gets cleanup wording.
      if (!/\b(clean ?-?up|litter pick ?-?up)\b/i.test(c.title)) {
        return `"${c.title}" is a Community Action Crew activity that isn't a cleanup; only cleanups have verified wording`;
      }
      return {
        title: "Community Action Crew Litter Cleanup",
        summary: "Join other high-school students for a litter cleanup with Keep Forsyth County Beautiful.",
        description: `Community Action Crew is Keep Forsyth County Beautiful's monthly litter cleanup for Forsyth County high-school students, who can earn service hours. This one meets at ${placeName}. A printable waiver is linked from the organization's events page.`,
        category: "environment",
        tags: ["Outdoors", "Teens", "Service hours"],
        ageNote:
          "Keep Forsyth County Beautiful describes this as an event for Forsyth County high-school students. It doesn't state an age requirement.",
        signup: {
          label: "RSVP on the event page",
          site: "Keep Forsyth County Beautiful's site",
          note: "RSVP on the event page. A printable waiver is linked from Keep Forsyth County Beautiful's events page.",
        },
        availabilityDetail:
          "RSVPs are taken on the event page, and places are limited. We can't confirm automatically whether any are left.",
        image: { alt: "Keep Forsyth County Beautiful's photo for this event", credit: "Keep Forsyth County Beautiful" },
      };
    },
  },
  {
    id: "chattahoochee-riverkeeper-cleanups",
    name: "Chattahoochee Riverkeeper cleanups",
    organizer: "Chattahoochee Riverkeeper",
    url: "https://chattahoochee.org/events/category/cleanup/",
    extractor: "jsonld-events",
    maxPages: 1,
    // The calendar's descriptions stop after a sentence or two; the site and youth
    // rules are on each cleanup's own page.
    detail: { extractor: "event-page-text", max: 8, contentClass: "tribe-events-single", endMarker: 'class="title-container"' },
    allowedHosts: ["chattahoochee.org"],
    include: /\bclean-?up\b/i,
    maxMiles: 32,
    // Cleanups move to wherever rain has carried the most trash, and the site is
    // sent to registered volunteers a week before. Only cleanups whose page says so,
    // and says they're generally inside I-285, are listed this way.
    unannounced: {
      statement: /\bThe exact address will be provided to registered volunteers a week before the event\b/i,
      region: /\bgenerally the cleanup is ITP\b/i,
      city: "Usually inside I-285",
      note: "Chattahoochee Riverkeeper sends the exact address to registered volunteers a week before the cleanup, and says it's generally inside I-285 (ITP), wherever recent rain has left the most trash.",
    },
    idPrefix: "chattahoochee-riverkeeper",
    mode: "propose",
    signupOnEventPage: true,
    listing(c) {
      // Only cleanups whose page states the youth rule we've read; anything else
      // (a paddle cleanup, an event elsewhere in the watershed) waits for a person.
      if (!RIVERKEEPER_YOUTH.test(c.text)) {
        return `"${c.title}" doesn't state the youth participation rule we've verified, so its ages need a person`;
      }
      const gear = /\bGloves and cleanup supplies provided\b/i.test(c.text) ? " Gloves and cleanup supplies are provided." : "";
      return {
        summary: "Pick up trash in or around the Chattahoochee River or a tributary with Chattahoochee Riverkeeper.",
        description: `${c.title} is a volunteer cleanup on Chattahoochee Riverkeeper's events calendar. Riverkeeper says its cleanups involve getting in or around the river or a tributary, where the trash is, so expect to get dirty and possibly wet.${gear} The exact site is sent to registered volunteers about a week before.`,
        category: "environment",
        tags: ["Outdoors", "River cleanup"],
        ageNote:
          'Chattahoochee Riverkeeper says: "Youth between the ages of 10 (minimum age) and 16 must have a Parent/Guardian onsite under their supervision the duration of the cleanup. No drop-offs are permitted." We read this as 16 and under needing an adult on site.',
        // "Between 10 and 16" is read as including 16-year-olds: the stricter reading.
        ages: { minAge: 10, guardianRequiredUnder: 17 },
        signup: {
          label: "Register on Chattahoochee Riverkeeper",
          site: "Chattahoochee Riverkeeper",
          note: "Register on the cleanup's event page. Everyone registers individually, including children who come with a parent. The exact site is sent to registered volunteers about a week before.",
        },
        availabilityDetail:
          "Registration is on Chattahoochee Riverkeeper's own form, which we can't check automatically, so we haven't confirmed whether places are left.",
      };
    },
  },
];

/**
 * Official pages that name an organization's volunteer programs. When a name
 * appears that isn't in `known`, it's reported for a person to look at: a new
 * ongoing role is never listed automatically, because its details need writing.
 */
export interface RoleWatch {
  id: string;
  name: string;
  organizer: string;
  url: string;
  /** Captures each program's name (group 1) from the page's text or headings. */
  pattern: RegExp;
  /** Whether `pattern` runs over heading text only (h2–h4) or the whole page text. */
  scope: "headings" | "text";
  /** Names already in the catalog, deliberately left out, or not programs at all. */
  known: string[];
}

export const ROLE_WATCHES: RoleWatch[] = [
  {
    id: "nfcc-student-roles",
    name: "NFCC student volunteering page",
    organizer: "North Fulton Community Charities",
    url: "https://nfcchelp.org/student-volunteer-opportunities/",
    pattern: /Sign Up to Volunteer (?:in|at) (?:the )?([A-Za-z][A-Za-z /&'-]{2,60})/g,
    scope: "text",
    known: ["Childcare", "Food Pantry/Thrift Shop", "Thrift Donor Door"],
  },
  {
    id: "dunwoody-nature-center-programs",
    name: "Dunwoody Nature Center volunteer page",
    organizer: "Dunwoody Nature Center",
    url: "https://dunwoodynature.org/volunteer/",
    // Program sections are the page's all-capitals headings.
    pattern: /^([A-Z][A-Z &'-]{5,60})$/gm,
    scope: "headings",
    known: ["SATURDAY VOLUNTEERS", "CORPORATE VOLUNTEER GROUPS", "JUNIOR COUNSELORS"],
  },
];
