// Curated catalog of real volunteer opportunities.
//
// Every listing was checked by hand against the organization's own website on
// the date in `lastVerifiedAt`; `sourceUrl` is the page it was checked against.
// Rules for editing:
// - Only add facts the official page states. Leave unknown fields null; never guess
//   dates, ages, locations or sign-up links.
// - Descriptions are written in our own words, not copied.
// - `signup.url` must be the organization's own registration page, application or
//   shift calendar, exactly as the organization publishes it.
// - Dated events drop off automatically after they end. Mark a cancelled event
//   with `isCancelled: true`, or delete it. Ongoing roles drop off 90 days after
//   `lastVerifiedAt`, so re-check them and update the date.
// - `availability` records what the sign-up page itself showed and when. Use
//   "unverified" when it can't be checked; never mark sign-up open without seeing it.
// - Run `npm run catalog:check` for a report of gaps and stale listings.
// See catalog-exclusions.ts for candidates that were left out, and why.

import type {
  DatedOpportunity,
  OngoingOpportunity,
  Opportunity,
  OpportunityImage,
  SignupAvailability,
} from "@/lib/types";
import { zonedTime } from "@/lib/time";

const TIME_ZONE = "America/New_York";
const VERIFIED_OCT_18_2026 = "2026-10-18";
const CHECKED_OCT_19_2026 = "2026-10-19";
const CHECKED_OCT_23_2026 = "2026-10-23";

// VolunteerHub's robots.txt disallows automated visits to its shift calendars
// (/vv2/), and they only render in a browser, so we can't confirm open shifts.
const VOLUNTEERHUB_UNVERIFIED: SignupAvailability = {
  status: "unverified",
  checkedAt: null,
  detail:
    "Shifts are only listed on VolunteerHub, which we can't check automatically, so we haven't confirmed whether any are open right now. If its calendar shows none, check back later.",
};

type Defaulted =
  | "timeZone"
  | "collectionMethod"
  | "isCancelled"
  | "tags"
  | "maxAge"
  | "recommendedMinAge"
  | "guardianRequiredUnder"
  | "venueName"
  | "address"
  | "zip"
  | "image";

type Defaults = Pick<OngoingOpportunity, Defaulted>;

const DEFAULTS: Defaults = {
  timeZone: TIME_ZONE,
  collectionMethod: "curated",
  isCancelled: false,
  tags: [],
  maxAge: null,
  recommendedMinAge: null,
  guardianRequiredUnder: null,
  venueName: null,
  address: null,
  zip: null,
  image: null,
};

type OngoingInput = Omit<OngoingOpportunity, Defaulted | "kind"> & Partial<Defaults>;
type EventInput = Omit<DatedOpportunity, Defaulted | "kind" | "startsAt" | "endsAt" | "timeConfirmed"> &
  Partial<Defaults> & {
    /** "YYYY-MM-DD" in Eastern Time. */
    date: string;
    /** "HH:MM" start and end, or null when the time hasn't been announced. */
    time: [string, string] | null;
  };

function ongoing(input: OngoingInput): OngoingOpportunity {
  return { ...DEFAULTS, ...input, kind: "ongoing" };
}

function event({ date, time, ...input }: EventInput): DatedOpportunity {
  const [start, end] = time ?? ["00:00", "23:59"];
  return {
    ...DEFAULTS,
    ...input,
    kind: "event",
    startsAt: zonedTime(date, start, TIME_ZONE).toISOString(),
    endsAt: zonedTime(date, end, TIME_ZONE).toISOString(),
    timeConfirmed: time !== null,
  };
}

// ---------------------------------------------------------------------------
// North Fulton Community Charities (Roswell)
// Verified: https://nfcchelp.org/student-volunteer-opportunities/ and
// https://nfcchelp.org/locations-hours/
// ---------------------------------------------------------------------------

const NFCC_SOURCE = "https://nfcchelp.org/student-volunteer-opportunities/";
const NFCC_LOCATION = {
  organizer: "North Fulton Community Charities",
  address: "11270 Elkins Rd, Roswell, GA 30076",
  city: "Roswell",
  zip: "30076",
  lat: 34.0542,
  lng: -84.33474,
  locationPrecision: "address" as const,
};
const NFCC_STUDENT_AGES = {
  minAge: 16,
  ageNote:
    "NFCC welcomes students 16 and up. Volunteers under 18 need a waiver signed by a parent. After your hours, NFCC can email a letter confirming your volunteer dates and times (allow 7–10 business days).",
};
const NFCC_THRIFT_PHOTO: OpportunityImage = {
  url: "https://nfcchelp.org/wp-content/uploads/2025/09/thrift-store-header-1-2.png",
  alt: "Volunteers and staff in the NFCC thrift shop",
  credit: "North Fulton Community Charities",
  sourceUrl: "https://nfcchelp.org/volunteering-at-nfcc/",
};
const NFCC_SIGNUP_NOTE =
  "NFCC schedules every volunteer in advance (no walk-ins). You'll need a VolunteerHub account to book a shift when one is posted.";

// ---------------------------------------------------------------------------
// Atlanta Community Food Bank — verified: https://www.acfb.org/volunteer/
// ---------------------------------------------------------------------------

const ACFB_COMMON = {
  organizer: "Atlanta Community Food Bank",
  category: "hunger" as const,
  minAge: 8,
  guardianRequiredUnder: 18,
  ageNote:
    "ACFB takes volunteers 8 and up at most ongoing projects. Anyone under 18 needs an adult chaperone for the whole shift. To register a minor, the adult signs up for the shift first, then emails volunteers@acfb.org with the youth's name and age.",
  signup: {
    url: "https://acfb.volunteerhub.com/vv2/",
    label: "Choose a shift on VolunteerHub",
    site: "VolunteerHub",
    note: "ACFB lists shifts for all of its locations on one VolunteerHub calendar. Look for shifts at this location.",
  },
  availability: VOLUNTEERHUB_UNVERIFIED,
  sourceUrl: "https://www.acfb.org/volunteer/",
  image: {
    url: "https://www.acfb.org/wp-content/uploads/Individual-HAC-1.png",
    alt: "Atlanta Community Food Bank volunteers packing boxes of food",
    credit: "Atlanta Community Food Bank",
    sourceUrl: "https://www.acfb.org/volunteer/",
  },
  schedule: "Shifts posted on ACFB's volunteer calendar",
  lastVerifiedAt: VERIFIED_OCT_18_2026,
};

// ---------------------------------------------------------------------------
// Meals by Grace (Cumming) — verified: https://mealsbygrace.org/Volunteer.aspx
// ---------------------------------------------------------------------------

const MBG_COMMON = {
  organizer: "Meals by Grace",
  category: "hunger" as const,
  address: "3540 Keith Bridge Rd, Cumming, GA 30041",
  city: "Cumming",
  zip: "30041",
  lat: 34.26091,
  lng: -84.06874,
  locationPrecision: "address" as const,
  signup: {
    url: "https://mealsbygrace.org/Calendar.aspx",
    label: "Register on the Meals by Grace calendar",
    site: "the Meals by Grace calendar",
    note: "Pick a service day on the calendar, then create an account or log in and choose your team.",
  },
  sourceUrl: "https://mealsbygrace.org/Volunteer.aspx",
  lastVerifiedAt: VERIFIED_OCT_18_2026,
};

// ---------------------------------------------------------------------------
// Trees Atlanta — verified from the public events calendar
// (https://www.treesatlanta.org/get-involved/events/), the volunteer page
// (https://treesatlanta.org/volunteer/) and safety rules
// (https://www.treesatlanta.org/safety-protocols/). The calendar lists each
// event's date, time and neighborhood; the meeting spot is on the event page.
// ---------------------------------------------------------------------------

const TREES_ATLANTA_AGE_NOTE =
  "Volunteers under 16 must come with a parent or guardian. Ages 16–17 may attend without one if they bring a waiver signed by a parent or guardian.";

function treesAtlanta(input: {
  id: string;
  title: string;
  kind: "planting" | "restoration";
  summary: string;
  date: string;
  path: string;
  venueName: string;
  lat: number;
  lng: number;
  locationPrecision: "place" | "area";
  image: string;
  /** Set when the event page says "ages 12 and up" (all restorations, some plantings). */
  ages12Up?: boolean;
  /** Open spots the event page's sign-up list showed when checked. */
  spotsLeft: number;
  /** When spotsLeft was seen; defaults to CHECKED_OCT_19_2026. */
  spotsCheckedAt?: string;
}): DatedOpportunity {
  const url = `https://www.treesatlanta.org${input.path}`;
  const planting = input.kind === "planting";
  const ages12Up = !planting || input.ages12Up === true;
  const { spotsLeft } = input;
  return event({
    id: input.id,
    title: input.title,
    summary: input.summary,
    description:
      planting && !ages12Up
        ? `${input.summary} This planting is open to all ages and is physically demanding; younger volunteers help with tasks like loosening root balls, mulching and watering. The exact meeting spot is on the event page.`
        : `${input.summary} The exact meeting spot is on the event page.`,
    category: "environment",
    tags: ["Outdoors", planting ? "Tree planting" : "Forest restoration"],
    date: input.date,
    time: ["09:00", "12:00"],
    organizer: "Trees Atlanta",
    venueName: input.venueName,
    city: "Atlanta",
    lat: input.lat,
    lng: input.lng,
    locationPrecision: input.locationPrecision,
    minAge: ages12Up ? 12 : 0,
    guardianRequiredUnder: 16,
    ageNote: ages12Up ? `This project is for volunteers 12 and up. ${TREES_ATLANTA_AGE_NOTE}` : TREES_ATLANTA_AGE_NOTE,
    signup: {
      url,
      label: "Register on Trees Atlanta",
      site: "Trees Atlanta",
      note: "Sign up on this event's Trees Atlanta page with a Trees Atlanta volunteer account. The page has the meeting spot and any last-minute changes.",
    },
    availability: {
      status: spotsLeft > 0 ? "open" : "full",
      checkedAt: input.spotsCheckedAt ?? CHECKED_OCT_19_2026,
      detail:
        spotsLeft === 0
          ? "Every volunteer spot was taken. Check the event page in case a spot opens up."
          : `The event page showed ${spotsLeft} open volunteer ${spotsLeft === 1 ? "spot" : "spots"}${spotsLeft <= 3 ? ", so it may fill soon" : ""}.`,
    },
    sourceUrl: url,
    image: {
      url: input.image,
      alt: `Trees Atlanta volunteers at a ${planting ? "tree planting" : "forest restoration project"}`,
      credit: "Trees Atlanta",
      sourceUrl: url,
    },
    lastVerifiedAt: CHECKED_OCT_19_2026,
  });
}

const TA_IMG = "https://e1.nmcdn.io/treesatl/wp-content/uploads";

export const CATALOG: Opportunity[] = [
  ongoing({
    ...NFCC_LOCATION,
    ...NFCC_STUDENT_AGES,
    id: "nfcc-student-pantry-thrift",
    title: "Student Volunteer: Food Pantry & Thrift Shop",
    summary: "Help North Fulton Community Charities' food pantry and thrift shop in Roswell.",
    description:
      "North Fulton Community Charities runs a food pantry and a thrift shop on Elkins Road in Roswell. Student volunteers sign up for scheduled shifts in either one.",
    category: "hunger",
    tags: ["Indoors", "Students 16+"],
    schedule: "Scheduled shifts; the pantry and thrift shop are open Monday–Saturday",
    venueName: "NFCC Food Pantry & Thrift Shop",
    signup: {
      url: "https://nfcc.volunteerhub.com/vv2/lp/StudentVolunteering/",
      label: "Choose a shift on VolunteerHub",
      site: "VolunteerHub",
      note: NFCC_SIGNUP_NOTE,
    },
    // Checked by hand in a browser.
    availability: {
      status: "none-listed",
      checkedAt: CHECKED_OCT_19_2026,
      detail:
        "NFCC's student sign-up page said \"There are no events at this time.\" The student program is ongoing, so new shifts may be posted later.",
    },
    sourceUrl: NFCC_SOURCE,
    image: NFCC_THRIFT_PHOTO,
    lastVerifiedAt: VERIFIED_OCT_18_2026,
  }),
  ongoing({
    ...NFCC_LOCATION,
    ...NFCC_STUDENT_AGES,
    id: "nfcc-student-childcare",
    title: "Student Volunteer: Childcare",
    summary: "Volunteer in NFCC's childcare area at its Elkins Road campus in Roswell.",
    description:
      "North Fulton Community Charities offers a childcare volunteer role for students. Role details and open shifts are listed on NFCC's VolunteerHub sign-up page.",
    category: "community",
    tags: ["Indoors", "Students 16+"],
    schedule: "Scheduled shifts listed on VolunteerHub",
    venueName: "NFCC, Elkins Road campus",
    // NFCC doesn't say which Elkins Road building hosts childcare.
    address: null,
    locationPrecision: "place",
    signup: {
      url: "https://nfcc.volunteerhub.com/vv2/lp/childcareattendant/",
      label: "Choose a shift on VolunteerHub",
      site: "VolunteerHub",
      note: NFCC_SIGNUP_NOTE,
    },
    availability: VOLUNTEERHUB_UNVERIFIED,
    sourceUrl: NFCC_SOURCE,
    lastVerifiedAt: VERIFIED_OCT_18_2026,
  }),
  ongoing({
    ...NFCC_LOCATION,
    ...NFCC_STUDENT_AGES,
    id: "nfcc-thrift-donor-door",
    title: "Thrift Donor Door & Sorting",
    summary: "Greet donors at NFCC's thrift donation door and help sort what comes in.",
    description:
      "Donations to NFCC's thrift shop and food pantry arrive at a donation door, where an attendant assists each donor. This role covers the donation door and sorting donations.",
    category: "community",
    tags: ["Indoors", "Students 16+"],
    schedule: "Shifts during donation hours, Monday–Saturday",
    venueName: "NFCC Thrift Shop donation door",
    signup: {
      url: "https://nfcc.volunteerhub.com/vv2/lp/thriftdonationdoorandsorting/",
      label: "Choose a shift on VolunteerHub",
      site: "VolunteerHub",
      note: NFCC_SIGNUP_NOTE,
    },
    availability: VOLUNTEERHUB_UNVERIFIED,
    sourceUrl: NFCC_SOURCE,
    image: NFCC_THRIFT_PHOTO,
    lastVerifiedAt: VERIFIED_OCT_18_2026,
  }),

  ongoing({
    ...ACFB_COMMON,
    id: "acfb-hunger-action-center",
    title: "Volunteer Shift at the Hunger Action Center",
    summary: "Volunteer at the Atlanta Community Food Bank's Hunger Action Center warehouse.",
    description:
      "The Hunger Action Center is the Atlanta Community Food Bank's warehouse. Choose an open shift there on ACFB's volunteer calendar.",
    tags: ["Indoors", "Family friendly"],
    venueName: "ACFB Hunger Action Center",
    address: "3400 N Desert Dr, Atlanta, GA 30344",
    city: "Atlanta",
    zip: "30344",
    lat: 33.65816,
    lng: -84.49501,
    locationPrecision: "address",
  }),
  ongoing({
    ...ACFB_COMMON,
    id: "acfb-marietta-community-food-center",
    title: "Volunteer at the Marietta Community Food Center",
    summary: "Help ACFB's Marietta Community Food Center provide food directly to families.",
    description:
      "ACFB's Community Food Centers provide food directly to families. Shifts at the Marietta center are on ACFB's volunteer calendar.",
    tags: ["Indoors", "Family friendly"],
    venueName: "ACFB Marietta Community Food Center",
    address: "1605 Austell Rd, Marietta, GA 30008",
    city: "Marietta",
    zip: "30008",
    lat: 33.91287,
    lng: -84.55576,
    locationPrecision: "address",
  }),
  ongoing({
    ...ACFB_COMMON,
    id: "acfb-stone-mountain-community-food-center",
    title: "Volunteer at the Stone Mountain Community Food Center",
    summary: "Help ACFB's Stone Mountain Community Food Center provide food directly to families.",
    description:
      "ACFB's Community Food Centers provide food directly to families. Shifts at the Stone Mountain center are on ACFB's volunteer calendar.",
    tags: ["Indoors", "Family friendly"],
    venueName: "ACFB Stone Mountain Community Food Center",
    address: "1979 Parker Ct, Suite D, Stone Mountain, GA 30087",
    city: "Stone Mountain",
    zip: "30087",
    lat: 33.8265,
    lng: -84.10608,
    locationPrecision: "address",
  }),

  ongoing({
    ...MBG_COMMON,
    id: "meals-by-grace-sunday-delivery",
    title: "Sunday Home-Delivery Teams",
    summary: "Pack and deliver groceries to Forsyth County families on Sunday afternoons.",
    description:
      "Every Sunday, Meals by Grace teams pack bread and desserts, canned goods and produce, run parking, fill detergent bottles and deliver to families' homes. Delivery-only drivers have their own arrival times.",
    tags: ["Indoors", "Family friendly", "Weekends"],
    schedule: "Sundays, about 1:00–2:30 PM (parking team arrives by 12:30 PM)",
    venueName: "Meals by Grace",
    minAge: 0,
    ageNote:
      "Meals by Grace says it has Sunday teams for every age, and young children can make blessing cards. Check each team's details when you register.",
    availability: {
      status: "open",
      checkedAt: CHECKED_OCT_19_2026,
      detail: "The calendar showed the next Sunday service (October 25) open for registration.",
    },
    image: {
      url: "https://mealsbygrace.org/images/new/volunteer1.jpg",
      alt: "Meals by Grace volunteers preparing food together",
      credit: "Meals by Grace",
      sourceUrl: "https://mealsbygrace.org/Volunteer.aspx",
    },
  }),
  ongoing({
    ...MBG_COMMON,
    id: "meals-by-grace-pantry",
    title: "Client Choice Pantry & Donation Sorting",
    summary: "Sort donations, stock shelves and shop alongside client families at a weekday pantry.",
    description:
      "During the week, Meals by Grace volunteers sort donations, stock shelves, prepare for events, build break bags and, after training, shop with client families in the Client Choice Pantry.",
    tags: ["Indoors", "Weekdays"],
    schedule: "Sorting and event prep Mon, Tue and Thu; Client Choice Pantry open Wed, 10 AM–4 PM",
    availability: {
      status: "open",
      checkedAt: CHECKED_OCT_19_2026,
      detail:
        "The calendar had Pantry Service and Pantry Prep shifts open for registration in late October; some Stock Pantry shifts were full.",
    },
    venueName: "Meals by Grace",
    minAge: null,
    ageNote: "Children as young as middle-school age may volunteer in the pantry if a parent also serves and supervises them.",
    image: {
      url: "https://mealsbygrace.org/images/new/volunteer2.jpg",
      alt: "A young volunteer stocking pantry shelves at Meals by Grace",
      credit: "Meals by Grace",
      sourceUrl: "https://mealsbygrace.org/Volunteer.aspx",
    },
  }),

  ongoing({
    id: "chattahoochee-nature-center-volunteer",
    title: "Volunteer at the Chattahoochee Nature Center",
    summary: "Apply to volunteer in one of the Nature Center's departments in Roswell.",
    description:
      "The Chattahoochee Nature Center places volunteers across its departments. Start with its volunteer application; once you're in, the Center emails a list of upcoming volunteer opportunities every two weeks.",
    category: "environment",
    tags: ["Outdoors", "Nature"],
    schedule: "After you apply; upcoming opportunities are emailed every two weeks",
    organizer: "Chattahoochee Nature Center",
    venueName: "Chattahoochee Nature Center",
    address: "9135 Willeo Rd, Roswell, GA 30075",
    city: "Roswell",
    zip: "30075",
    lat: 34.0046,
    lng: -84.38101,
    locationPrecision: "place",
    minAge: null,
    ageNote:
      "For volunteers under 18, a parent completes the Volunteer Application and Volunteer Waiver. Groups need 1 adult for every 8 volunteers aged 12–15.",
    signup: {
      url: "https://evergreen.humanitru.com/web/campaigns/chattahoochee-nature-center~cnc-volunteer-application?tab_4864=id%3A15035",
      label: "Apply on Humanitru",
      site: "Humanitru",
      note: "The application opens the Center's Humanitru volunteer portal, where you create an account.",
    },
    availability: {
      status: "open",
      checkedAt: CHECKED_OCT_19_2026,
      detail:
        "The volunteer application was open. Specific opportunities aren't listed publicly: the Center emails them to volunteers after they apply.",
    },
    sourceUrl: "https://chattnaturecenter.org/support-us/volunteer/",
    lastVerifiedAt: CHECKED_OCT_19_2026,
  }),

  ongoing({
    id: "furkids-cat-shelter-caretaker",
    title: "Cat Shelter Caretaker",
    summary: "Feed, clean up after and socialize about 200 cats at Furkids' Cumming headquarters.",
    description:
      "Cat Shelter Caretakers refresh food and water, clean litter boxes, sweep and mop, and spend time socializing the cats at Furkids' headquarters shelter in Cumming.",
    category: "animals",
    tags: ["Indoors", "Family friendly"],
    schedule: "Shifts booked on VolunteerHub after training",
    organizer: "Furkids",
    venueName: "Furkids Headquarters Cat Shelter",
    address: "5235 Union Hill Rd, Cumming, GA 30040",
    city: "Cumming",
    zip: "30040",
    // The address didn't geocode; this is the ZIP code's center.
    lat: 34.2234,
    lng: -84.1764,
    locationPrecision: "area",
    minAge: 0,
    guardianRequiredUnder: 16,
    ageNote: "Children under 16 are welcome with a parent or guardian, who registers with them on VolunteerHub.",
    signup: {
      url: "https://furkids.volunteerhub.com/vv2/",
      label: "Sign up on VolunteerHub",
      site: "VolunteerHub",
      note: "Create a VolunteerHub account (with a parent if you're under 16) and complete the required training before booking shifts.",
    },
    availability: VOLUNTEERHUB_UNVERIFIED,
    sourceUrl: "https://furkids.org/volunteer/youth-opportunities",
    lastVerifiedAt: VERIFIED_OCT_18_2026,
  }),

  ongoing({
    id: "lifeline-fulton-county-animal-services",
    title: "Shelter Volunteer at Fulton County Animal Services",
    summary: "Volunteer with LifeLine Animal Project at Fulton County's animal shelter.",
    description:
      "LifeLine Animal Project runs Fulton County's open-intake animal shelter. New volunteers create an account and attend an orientation at the shelter where they'll volunteer.",
    category: "animals",
    tags: ["Indoors"],
    schedule: "Ongoing after orientation",
    organizer: "LifeLine Animal Project",
    venueName: "Fulton County Animal Services",
    address: "1251 Fulton Industrial Blvd NW, Atlanta, GA 30336",
    city: "Atlanta",
    zip: "30336",
    lat: 33.78042,
    lng: -84.50994,
    locationPrecision: "address",
    minAge: 10,
    guardianRequiredUnder: 18,
    ageNote:
      "Volunteers 10 and up are welcome, but under 18 must be with a parent, guardian or designated adult volunteer 21 or older at all times, including orientation, and youth can't handle animals themselves. Fulton County requires volunteers to be 18 to handle dogs.",
    signup: {
      // LifeLine's youth application (ages 10–17). Its adult (18+) form is ApplicationFormNumber=1.
      url: "https://app.betterimpact.com/Application?OrganizationGuid=6a644418-241d-469a-b793-97816568a197&ApplicationFormNumber=2",
      label: "Apply on BetterImpact",
      site: "BetterImpact",
      note: "This is LifeLine's youth application (ages 10–17), completed with a parent or guardian. Volunteers 18 and up use the adult application linked from that page. After applying, sign up for an orientation at the shelter.",
    },
    availability: {
      status: "open",
      checkedAt: CHECKED_OCT_19_2026,
      detail: "The youth volunteer application was open. Shifts are booked after orientation.",
    },
    sourceUrl: "https://lifelineanimal.org/volunteer/",
    image: {
      url: "https://lifelineanimal.org/wp-content/uploads/2021/01/volunteer-scaled.jpg",
      alt: "LifeLine Animal Project volunteers with a shelter dog",
      credit: "LifeLine Animal Project",
      sourceUrl: "https://lifelineanimal.org/volunteer/",
    },
    lastVerifiedAt: VERIFIED_OCT_18_2026,
  }),

  ongoing({
    id: "fulton-county-library-volunteer",
    title: "Library Volunteer",
    summary: "Shelve materials, help with clerical tasks and support programs at Fulton County libraries.",
    description:
      "After an orientation, Fulton County Library System volunteers are assigned 1–2 hour shifts such as clerical help, shelving and crowd control at programs. Applicants rank three preferred branches.",
    category: "community",
    tags: ["Indoors"],
    schedule: "1–2 hour shifts assigned after orientation",
    organizer: "Fulton County Library System",
    city: "Fulton County Library branches",
    lat: null,
    lng: null,
    locationPrecision: "multiple",
    minAge: null,
    ageNote: "Applicants under 18 use the PDF application, which needs a parent or guardian signature.",
    availability: {
      status: "waitlist",
      checkedAt: CHECKED_OCT_19_2026,
      detail:
        "The library says most volunteer projects are filled and most branches have a waitlist, but it is always accepting applications.",
    },
    signup: {
      url: "https://www.fulcolibrary.org/volunteer-at-fulcolibrary/",
      label: "Apply for the waitlist",
      site: "the library's website",
      note: "Under 18: print the PDF application, get a parent or guardian's signature and return it. Adults apply online on the same page.",
    },
    sourceUrl: "https://www.fulcolibrary.org/volunteer-at-fulcolibrary/",
    lastVerifiedAt: CHECKED_OCT_19_2026,
  }),
  ongoing({
    id: "forsyth-library-summer-volunteen",
    title: "Summer VolunTEEN",
    summary: "Help with Summer Reading events, patron sign-ups and shelving at Forsyth County libraries.",
    description:
      "Forsyth County Public Library's Summer VolunTEEN program has teens help at Summer Reading events, sign patrons up and sort or shelve materials. A mandatory information session comes before applying.",
    category: "education",
    tags: ["Indoors", "Summer", "Teens"],
    schedule: "Summer program; applications open each February",
    organizer: "Forsyth County Public Library",
    city: "Forsyth County Public Library branches",
    lat: null,
    lng: null,
    locationPrecision: "multiple",
    minAge: 14,
    ageNote: "Open to rising 9th–12th graders who are at least 14.",
    availability: {
      status: "not-yet-open",
      checkedAt: CHECKED_OCT_19_2026,
      detail: "The 2026 application window has closed. The library says the 2027 application process begins in February 2027.",
    },
    signup: {
      url: "https://forsythpl.org/volunteer/",
      label: "View program details",
      site: "the library's website",
      note: "Applications aren't open yet. The library's volunteer page has the information-session and application links when the 2027 process starts.",
    },
    sourceUrl: "https://forsythpl.org/volunteer/",
    lastVerifiedAt: CHECKED_OCT_19_2026,
  }),

  event({
    id: "sweep-the-hooch-2027",
    title: "Sweep the Hooch 2027",
    summary: "Join Chattahoochee Riverkeeper's annual watershed-wide trash cleanup by foot or by boat.",
    description:
      "Sweep the Hooch is Chattahoochee Riverkeeper's annual trash cleanup across the Chattahoochee watershed, with walking, wading and paddling sites. Volunteers choose a cleanup site when registration opens.",
    category: "environment",
    tags: ["Outdoors", "Annual event"],
    date: "2027-03-20",
    time: null,
    organizer: "Chattahoochee Riverkeeper",
    city: "Cleanup sites across the Chattahoochee watershed",
    lat: null,
    lng: null,
    locationPrecision: "multiple",
    minAge: 10,
    ageNote:
      "Walkers and waders must be at least 10, solo paddlers at least 15, and tandem paddlers at least 10 with an adult who is 21 or older. Children must be supervised by an adult who stays on site the whole time.",
    availability: {
      status: "not-yet-open",
      checkedAt: CHECKED_OCT_19_2026,
      detail: "Volunteer registration opens in February 2027. The 2027 list of cleanup sites hasn't been published yet.",
    },
    signup: {
      url: "https://chattahoochee.org/sweep-the-hooch/",
      label: "View event details",
      site: "Chattahoochee Riverkeeper's site",
      note: "Registration isn't open yet. Chattahoochee Riverkeeper says volunteer registration opens in February 2027.",
    },
    sourceUrl: "https://chattahoochee.org/sweep-the-hooch/",
    lastVerifiedAt: CHECKED_OCT_19_2026,
  }),

  treesAtlanta({
    id: "trees-atlanta-memorial-park-restoration-2026-10-24",
    title: "Forest Restoration in Atlanta Memorial Park",
    kind: "restoration",
    summary: "Help restore a healthy, sustainable forest in Atlanta Memorial Park.",
    date: "2026-10-24",
    path: "/get-involved/events/forest-restoration-in-atlanta-memorial-park-a0VUd00000YAahmMAD",
    venueName: "Atlanta Memorial Park",
    lat: 33.81288,
    lng: -84.40187,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/09/15c3c01bf6add47a5b68442139126610.jpg/v:1-width:720-fit:contain/15c3c01bf6add47a5b68442139126610.webp?signature=ead19d6f`,
    spotsLeft: 1,
  }),
  treesAtlanta({
    id: "trees-atlanta-piedmont-park-planting-2026-10-31",
    title: "Tree Planting in Piedmont Park",
    kind: "planting",
    summary: "Plant about 44 new trees in Piedmont Park.",
    date: "2026-10-31",
    path: "/get-involved/events/tree-planting-in-piedmont-park-a0VUd00000Y1lSjMAJ",
    venueName: "Piedmont Park",
    lat: 33.78905,
    lng: -84.37189,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/09/2fefb584c6c4c348d2b7ddd01833219b.jpg/v:1-width:720-fit:contain/2fefb584c6c4c348d2b7ddd01833219b.webp?signature=8010128d`,
    // 10 open on Oct 19; FULL with 0 available when checked by hand in a browser on Oct 23.
    spotsLeft: 0,
    spotsCheckedAt: CHECKED_OCT_23_2026,
  }),
  treesAtlanta({
    id: "trees-atlanta-grant-park-planting-2026-11-07",
    title: "Tree Planting in Grant Park",
    kind: "planting",
    summary: "Plant 60 new trees in Grant Park.",
    date: "2026-11-07",
    path: "/get-involved/events/tree-planting-in-grant-park-a0VUd00000XqmyPMAR",
    venueName: "Grant Park",
    lat: 33.73586,
    lng: -84.37093,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/08/2409ed75e8c09cc4f3f1c75475c1611f-scaled.jpg/v:1-width:720-fit:contain/2409ed75e8c09cc4f3f1c75475c1611f-scaled.webp?signature=b94852ad`,
    spotsLeft: 0,
  }),
  treesAtlanta({
    id: "trees-atlanta-morningside-planting-2026-11-07",
    title: "Tree Planting in Morningside Nature Preserve",
    kind: "planting",
    summary: "Plant 23 new trees in Morningside Nature Preserve.",
    date: "2026-11-07",
    path: "/get-involved/events/tree-planting-in-morningside-nature-preserve-a0VUd00000YVj5JMAT",
    venueName: "Morningside Nature Preserve",
    lat: 33.80543,
    lng: -84.35693,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/10/2b9c641296725074554e83a8babb0263.jpg/v:1-width:720-fit:contain/2b9c641296725074554e83a8babb0263.webp?signature=d2036dc4`,
    ages12Up: true,
    spotsLeft: 25,
  }),
  treesAtlanta({
    id: "trees-atlanta-north-buckhead-planting-2026-11-14",
    title: "PLANTLANTA: Tree Planting in North Buckhead",
    kind: "planting",
    summary: "Plant 42 new trees in North Buckhead as part of Trees Atlanta's PLANTLANTA plantings.",
    date: "2026-11-14",
    path: "/get-involved/events/plantlanta-tree-planting-in-north-buckhead-a0VUd00000XjNK4MAN",
    venueName: "North Buckhead neighborhood",
    // Neighborhood-level location: the center of ZIP 30342.
    lat: 33.8843,
    lng: -84.375,
    locationPrecision: "area",
    image: `${TA_IMG}/2026/08/aecf3e7abd8fb13090a389783e0f1ee9.jpg/v:1-width:720-fit:contain/aecf3e7abd8fb13090a389783e0f1ee9.webp?signature=228ea4c1`,
    spotsLeft: 31,
  }),
  treesAtlanta({
    id: "trees-atlanta-candler-park-planting-2026-11-21",
    title: "Tree Planting in Candler Park",
    kind: "planting",
    summary: "Plant about 55 new trees in Candler Park.",
    date: "2026-11-21",
    path: "/get-involved/events/tree-planting-in-candler-park-a0VUd00000Y7huHMAR",
    venueName: "Candler Park",
    lat: 33.76839,
    lng: -84.33768,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/09/1d8f31fec297abb6c4a4899b215c05c6.jpg/v:1-width:720-fit:contain/1d8f31fec297abb6c4a4899b215c05c6.webp?signature=cb0915ea`,
    spotsLeft: 23,
  }),
  treesAtlanta({
    id: "trees-atlanta-underwood-hills-restoration-2026-11-21",
    title: "Forest Restoration in Underwood Hills Park",
    kind: "restoration",
    summary: "Help restore a healthy, sustainable forest in Underwood Hills Park.",
    date: "2026-11-21",
    path: "/get-involved/events/forest-restoration-in-underwood-hills-park-a0VUd00000Ybf0cMAB",
    venueName: "Underwood Hills Park",
    lat: 33.80594,
    lng: -84.41632,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/10/83fc66063b1facbb1ec8f224b91fa8ff.jpg/v:1-width:720-fit:contain/83fc66063b1facbb1ec8f224b91fa8ff.webp?signature=f06fa394`,
    spotsLeft: 28,
  }),
  treesAtlanta({
    id: "trees-atlanta-grant-park-planting-2026-12-05",
    title: "Tree Planting in Grant Park",
    kind: "planting",
    summary: "Plant about 24 new trees in Grant Park.",
    date: "2026-12-05",
    path: "/get-involved/events/tree-planting-in-grant-park-a0VUd00000Y8znVMAR",
    venueName: "Grant Park",
    lat: 33.73586,
    lng: -84.37093,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/09/06d298d9328e2a3b9102874e74c1afe1.jpg/v:1-width:720-fit:contain/06d298d9328e2a3b9102874e74c1afe1.webp?signature=5617683d`,
    spotsLeft: 12,
  }),
  treesAtlanta({
    id: "trees-atlanta-morningside-restoration-2026-12-05",
    title: "Forest Restoration in Morningside Nature Preserve",
    kind: "restoration",
    summary: "Help restore a healthy, sustainable forest in Morningside Nature Preserve.",
    date: "2026-12-05",
    path: "/get-involved/events/forest-restoration-in-morningside-nature-preserve-a0VUd00000YbfILMAZ",
    venueName: "Morningside Nature Preserve",
    lat: 33.80543,
    lng: -84.35693,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/10/4c6769b3488ed46e3fdc4b1f53c48884.jpg/v:1-width:720-fit:contain/4c6769b3488ed46e3fdc4b1f53c48884.webp?signature=28254cb7`,
    spotsLeft: 20,
  }),
  treesAtlanta({
    id: "trees-atlanta-loring-heights-planting-2026-12-12",
    title: "Tree Planting in Loring Heights",
    kind: "planting",
    summary: "Plant about 30 trees in Loring Heights Park.",
    date: "2026-12-12",
    path: "/get-involved/events/tree-planting-in-loring-heights-a0VUd00000XtrThMAJ",
    venueName: "Loring Heights Park",
    lat: 33.79867,
    lng: -84.39817,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/09/86a43736f166674a11f4a937d6af9f1f.jpg/v:1-width:720-fit:contain/86a43736f166674a11f4a937d6af9f1f.webp?signature=706efa26`,
    spotsLeft: 20,
  }),
  treesAtlanta({
    id: "trees-atlanta-memorial-park-restoration-2026-12-12",
    title: "Forest Restoration in Atlanta Memorial Park",
    kind: "restoration",
    summary: "Help restore a healthy, sustainable forest in Atlanta Memorial Park.",
    date: "2026-12-12",
    path: "/get-involved/events/forest-restoration-in-atlanta-memorial-park-a0VUd00000YAn8jMAD",
    venueName: "Atlanta Memorial Park",
    lat: 33.81288,
    lng: -84.40187,
    locationPrecision: "place",
    image: `${TA_IMG}/2026/09/4b3a6dccce9e6ce2e970620687030662.jpg/v:1-width:720-fit:contain/4b3a6dccce9e6ce2e970620687030662.webp?signature=c9a681fb`,
    spotsLeft: 24,
  }),
  // -------------------------------------------------------------------------
  // Added 2026-10-23 (catalog expansion). Verified on each organization's own
  // pages that day; see the comments on each listing.
  // -------------------------------------------------------------------------

  // Verified: https://dunwoodynature.org/volunteer/ (schedule, address, ages) and
  // the Second Saturday sign-up form, which listed this date with 6 of 30 spots open.
  event({
    id: "dunwoody-nature-center-second-saturday-2026-12-12",
    title: "Second Saturday Volunteer Day & Volunteer Appreciation",
    summary: "Help with trail maintenance, habitat restoration and park upkeep at Dunwoody Nature Center.",
    description:
      "Dunwoody Nature Center's monthly community volunteer morning. Tasks depend on the park's needs and can include clearing trails, weeding and removing invasive plants, spreading mulch and planting. December's session doubles as the center's volunteer appreciation day. Arrive 10–15 minutes early to check in at the front of the Main Building.",
    category: "environment",
    tags: ["Outdoors", "Family friendly", "Weekends"],
    date: "2026-12-12",
    time: ["09:00", "11:00"],
    organizer: "Dunwoody Nature Center",
    venueName: "Dunwoody Nature Center",
    address: "5343 Roberts Dr, Dunwoody, GA 30338",
    city: "Dunwoody",
    zip: "30338",
    lat: 33.95536,
    lng: -84.33623,
    locationPrecision: "address",
    minAge: 0,
    ageNote:
      "Dunwoody Nature Center says all ages are welcome, but children must be accompanied by an adult. It doesn't say up to what age, so teens coming alone should check with volunteer@dunwoodynature.org first.",
    signup: {
      url: "https://dunwoodynature.app.neoncrm.com/forms/28",
      label: "Sign up on the Nature Center's form",
      site: "Dunwoody Nature Center's sign-up form",
      note: "Pick the December 12 date on the Second Saturday Volunteers form and sign the volunteer waiver.",
    },
    availability: {
      status: "open",
      checkedAt: CHECKED_OCT_23_2026,
      detail: "The sign-up form showed 6 of 30 volunteer spots open for December 12.",
    },
    sourceUrl: "https://dunwoodynature.org/volunteer/",
    lastVerifiedAt: CHECKED_OCT_23_2026,
  }),

  // Verified: https://www.fostercares.org/volunteer (tasks, locations, hours, age
  // rules) and the Fulton County Library youth volunteer flyer (May 2026), which
  // states the same age rules for youth volunteers.
  ongoing({
    id: "foster-care-support-foundation-volunteer",
    title: "Distribution Center & Resale Store Volunteer",
    summary: "Sort, check and pack clothing, toys and baby gear for foster children in Roswell.",
    description:
      "Foster Care Support Foundation gives clothing, toys and equipment to children in foster care. Volunteers at its Roswell distribution center sort and size donations, check that toys and infant equipment are safe, pack orders and help foster parents on appointment days. Its Fostering Hope Bargain Resale Store (608 Holcomb Bridge Rd, Suite 210) also needs help organizing, tagging and hanging items for sale.",
    category: "community",
    tags: ["Indoors"],
    schedule: "Distribution center Tue–Sat, 9:30 AM–5 PM; resale store Mon–Sat, 10 AM–5 PM",
    organizer: "Foster Care Support Foundation",
    venueName: "Foster Care Support Foundation Distribution Center",
    address: "115 Mansell Pl, Roswell, GA 30076",
    city: "Roswell",
    zip: "30076",
    lat: 34.05259,
    lng: -84.32915,
    locationPrecision: "address",
    minAge: null,
    guardianRequiredUnder: 16,
    ageNote:
      "Volunteers under 16 must come with an adult chaperone, and volunteers under 18 need a waiver signed by a parent or guardian (request it through the volunteer form). No minimum age is stated.",
    signup: {
      url: "https://www.fostercares.org/volunteer",
      label: "Request a volunteer time",
      site: "Foster Care Support Foundation's site",
      note: "Use the volunteer form on the foundation's page to request a time; the foundation schedules volunteers from those requests.",
    },
    availability: {
      status: "unverified",
      checkedAt: null,
      detail:
        "Volunteers request a time through the foundation's form, and it doesn't publish open shifts, so we can't confirm current availability.",
    },
    sourceUrl: "https://www.fostercares.org/volunteer",
    lastVerifiedAt: CHECKED_OCT_23_2026,
  }),

  // Verified: https://focus-ga.org/getinvolved/volunteer/ (eligibility, roles and
  // the application link).
  ongoing({
    id: "focus-volunteer",
    title: "Volunteer with Children & Young Adults with Disabilities",
    summary: "Support FOCUS programs for children and young adults with developmental and physical disabilities.",
    description:
      "FOCUS (Families of Children Under Stress) runs camps, respite programs and family events for children and young adults with disabilities. Volunteers 14 and up can help at programs such as Extra Special Saturday (specialized childcare, about 5 hours) and the summer Camp Hollywood day camp, or with office projects. Overnight camps are for volunteers 18 and older.",
    category: "community",
    tags: ["Teens", "Kids & families"],
    schedule: "Opportunities posted year-round in the FOCUS volunteer portal after you apply",
    organizer: "FOCUS",
    city: "FOCUS programs around metro Atlanta (office in Atlanta, 30340)",
    lat: null,
    lng: null,
    locationPrecision: "multiple",
    minAge: 14,
    ageNote:
      "Volunteers must be at least 14. Overnight camps require volunteers 18 and older, and volunteers 18 and older complete a background check first. FOCUS expects volunteers to participate independently.",
    signup: {
      url: "https://focus-ga.my.site.com/s/volunteer-registration",
      label: "Apply on the FOCUS volunteer portal",
      site: "the FOCUS volunteer portal",
      note: "Create a volunteer account with the application; current opportunities appear after you log in.",
    },
    availability: {
      status: "unverified",
      checkedAt: null,
      detail:
        "FOCUS lists specific opportunities only inside its volunteer portal after you apply and log in, so we can't confirm what's open right now.",
    },
    sourceUrl: "https://focus-ga.org/getinvolved/volunteer/",
    lastVerifiedAt: CHECKED_OCT_23_2026,
  }),
];
