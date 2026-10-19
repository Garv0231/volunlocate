// Candidates researched on 2026-10-18 but left out of the catalog, and why.
// Revisit these when the missing information becomes available. This list is
// documentation only; nothing here is shown on the site.

export interface Exclusion {
  name: string;
  organizer: string;
  url: string;
  reason: string;
}

export const EXCLUSIONS: Exclusion[] = [
  {
    name: "Puppy Socialization (ages 13–18 with a parent)",
    organizer: "Furkids",
    url: "https://furkids.org/volunteer/youth-opportunities",
    reason: "The youth page doesn't say where puppy socialization takes place.",
  },
  {
    name: "Read to Cats (FurTales)",
    organizer: "Furkids",
    url: "https://furkids.org/volunteer/youth-opportunities",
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
    name: "Jonesboro and southwest Atlanta Community Food Centers",
    organizer: "Atlanta Community Food Bank",
    url: "https://www.acfb.org/volunteer/",
    reason: "Verified, but left out because they are 29–39 miles from Alpharetta, outside the North Atlanta focus.",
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
    name: "The Place of Forsyth County, Friendship Circle of Atlanta, The Drake House",
    organizer: "Various",
    url: "",
    reason: "Volunteer age rules and sign-up pages couldn't be confirmed on official pages.",
  },
  {
    name: "Hands On Atlanta and United Way of Greater Atlanta listings",
    organizer: "Hands On Atlanta / United Way",
    url: "https://volunteer.handsonatlanta.org",
    reason: "Their listings would need a data partnership or API key; not copied by hand.",
  },
];
