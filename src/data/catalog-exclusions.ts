// Candidates researched on 2026-10-18 (and 2026-10-23) but left out of the
// catalog, and why.
// Revisit these when the missing information becomes available. This list is
// documentation only; nothing here is shown on the site.

export interface Exclusion {
  name: string;
  organizer: string;
  url: string;
  reason: string;
}

export const EXCLUSIONS: Exclusion[] = [
  // Researched on 2026-11-14.
  {
    name: "Chattahoochee Riverkeeper cleanups announced as \"save the date\"",
    organizer: "Chattahoochee Riverkeeper",
    url: "https://chattahoochee.org/events/category/cleanup/",
    reason:
      "Until a cleanup's page has its registration details (\"More details to come\"), it gives no ages or sign-up, so automatic discovery reports it for review. Once the page says the site is sent to registered volunteers and states the youth rules, it's listed with \"Location shared after sign-up\".",
  },
  {
    name: "Volunteer Orientation (monthly)",
    organizer: "Chattahoochee Nature Center",
    url: "https://chattnaturecenter.org/events/volunteer-orientation/",
    reason: "An introduction to the volunteer program (ages 12+), not a service project. The Nature Center's volunteer listing covers how to join.",
  },
  {
    name: "City event volunteering",
    organizer: "City of Johns Creek",
    url: "https://johnscreekga.gov/community/volunteer/",
    reason: "Rechecked: the page now loads, but time slots are only listed inside the city's Rec1 system after creating an account, and no age policy is stated.",
  },
  {
    name: "Recycling events, storm-drain marking, Adopt-a-Road and docent program",
    organizer: "Keep North Fulton Beautiful",
    url: "https://keepnorthfultonbeautiful.org/volunteer",
    reason: "Sign-up is by email or through third-party listings, with no dates, ages or locations on the page. The recycling center role, which has all of these, is listed.",
  },
  {
    name: "Trees Atlanta weekend projects at other parks (Kirkwood, Sylvan Hills, Frazer Forest and others)",
    organizer: "Trees Atlanta",
    url: "https://www.treesatlanta.org/get-involved/events/",
    reason: "Their meeting places have no verified coordinates yet. Automatic discovery lists them for review; adding a place to Trees Atlanta's places in discovery-sources.ts lets them be proposed.",
  },
  {
    name: "Puppy Socialization (ages 13–18 with a parent)",
    organizer: "Furkids",
    url: "https://furkids.org/volunteer/youth-opportunities/",
    reason: "The youth page doesn't say where puppy socialization takes place.",
  },
  {
    name: "Read to Cats (FurTales)",
    organizer: "Furkids",
    url: "https://furkids.org/volunteer/youth-opportunities/",
    reason: "Held at Clancey's Cat Café, but the page gives no address.",
  },
  {
    name: "Volunteer program",
    organizer: "Autrey Mill Nature Preserve (Johns Creek)",
    url: "https://autreymill.org/volunteer/",
    reason: "The volunteer page is written for court-ordered community service and states no student or age policy.",
  },
  {
    name: "Volunteers-In-Parks",
    organizer: "Chattahoochee River National Recreation Area (NPS)",
    url: "https://www.nps.gov/chat/getinvolved/volunteer.htm",
    reason: "No current opportunities listed, no online registration (phone or email only) and no youth age rules.",
  },
  {
    name: "Build site and ReStore volunteering",
    organizer: "Habitat for Humanity North Central Georgia",
    url: "https://www.habitat-ncg.org/volunteer",
    reason: "The volunteer page's content loads only with JavaScript, so ages and sign-up details couldn't be verified.",
  },
  {
    name: "Shelter volunteering (Alpharetta campus)",
    organizer: "Atlanta Humane Society",
    url: "https://atlantahumane.org/",
    reason: "The site blocks automated requests, so age rules and sign-up details couldn't be verified.",
  },
  {
    name: "Shelter volunteering",
    organizer: "Forsyth County Animal Services (Georgia)",
    url: "https://www.forsythco.com/",
    reason: "The county's application says volunteers must be 18 or older, so it isn't open to high-school students.",
  },
  {
    name: "Keep Alpharetta Beautiful (Adopt-a-Mile, resource center)",
    organizer: "City of Alpharetta",
    url: "https://www.alpharetta.ga.us/",
    reason: "No official sign-up page found; only a staff email contact in older news articles.",
  },
  {
    name: "Adopt-A-Road",
    organizer: "City of Roswell / Keep Roswell Beautiful",
    url: "https://roswellgov.com/Adopt-A-Road",
    reason: "A group commitment (at least six cleanups a year) with no stated age policy or individual sign-up.",
  },
  {
    name: "Hunger Action Center, Jonesboro and southwest Atlanta Community Food Centers",
    organizer: "Atlanta Community Food Bank",
    url: "https://www.acfb.org/volunteer/",
    reason:
      "Verified, but left out because they are 29–39 miles from Alpharetta, outside the North Atlanta focus. The Hunger Action Center (3400 N Desert Dr, 30344; 31 miles) was listed until 2026-10-23 and removed for the same reason.",
  },
  {
    name: "Weekday and south-metro Trees Atlanta projects",
    organizer: "Trees Atlanta",
    url: "https://www.treesatlanta.org/get-involved/events/",
    reason: "Only Saturday projects in parks closest to North Fulton were added; weekday projects conflict with school hours.",
  },
  {
    name: "Volunteer workdays and orientations",
    organizer: "Chattahoochee Nature Center",
    url: "https://chattnaturecenter.org/events/",
    reason: "No upcoming volunteer-specific events were on the public calendar on 2026-10-18.",
  },
  {
    name: "The Place of Forsyth County, The Drake House",
    organizer: "Various",
    url: "",
    reason: "Volunteer age rules and sign-up pages couldn't be confirmed on official pages.",
  },
  {
    name: "Teen volunteers",
    organizer: "Friendship Circle of Atlanta",
    url: "https://www.fcatlanta.org/teen-volunteers",
    reason:
      "Rechecked 2026-10-23: the teen intake form and meeting process are published, but the page states no minimum age and doesn't say where teen programs meet.",
  },
  {
    name: "2026 Eco-Stewardship program",
    organizer: "City of Sandy Springs",
    url: "https://www.sandyspringsga.gov/sandy-springs-eco-stewardship-program/",
    reason: "A full-course commitment from April 25 to December 18, 2026, already under way; no minimum age stated (\"adults and older teens\").",
  },
  {
    name: "Rivers Alive cleanups (Milton, Roswell)",
    organizer: "City of Milton / City of Roswell",
    url: "https://www.miltonga.gov",
    reason:
      "No 2026 Milton cleanup had been announced on 2026-10-23 (2025's was November 2). Roswell's 2026 cleanup was September 19, already past.",
  },
  {
    name: "City volunteer program (POINT)",
    organizer: "City of Johns Creek",
    url: "https://johnscreekga.gov/community/volunteer",
    reason: "The city's site refused our request (HTTP 403), so events, ages and sign-up details couldn't be verified.",
  },
  {
    name: "Meals on Wheels and other volunteering",
    organizer: "Senior Services North Fulton",
    url: "",
    reason: "Delivery drivers must be over 21; no official page found stating an age policy for other roles.",
  },
  {
    name: "Shelter volunteering",
    organizer: "Forsyth County Humane Society",
    url: "",
    reason: "The only age policy found was a 2018 form, not a current official page.",
  },
  {
    name: "Second Saturday volunteer day, November 14, 2026",
    organizer: "Dunwoody Nature Center",
    url: "https://dunwoodynature.app.neoncrm.com/forms/28",
    reason: "The sign-up form listed only December 12 on 2026-10-23, so November wasn't added.",
  },
  {
    name: "Hands On Atlanta and United Way of Greater Atlanta listings",
    organizer: "Hands On Atlanta / United Way",
    url: "https://volunteer.handsonatlanta.org",
    reason: "Their listings would need a data partnership or API key; not copied by hand.",
  },
];
