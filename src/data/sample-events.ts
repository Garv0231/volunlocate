// SAMPLE DATA ONLY. These listings, organizations and venues are fictional and
// exist to preview the interface. Sign-up links point to example.org, a
// reserved placeholder domain. Event dates are generated relative to "today" so
// the preview always has upcoming events.

import type { CategoryId } from "@/lib/categories";
import { addDays, zonedTime } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

interface SampleBase {
  id: string;
  title: string;
  summary: string;
  description: string;
  category: CategoryId;
  tags: string[];
  organizer: string;
  venueName: string;
  city: string;
  zip: string;
  lat: number;
  lng: number;
  minAge: number | null;
  maxAge: number | null;
  ageNote: string | null;
  isCancelled?: boolean;
}

interface SampleEvent extends SampleBase {
  kind: "event";
  dayOffset: number;
  start: string;
  durationMinutes: number | null;
}

interface SampleOngoing extends SampleBase {
  kind: "ongoing";
  schedule: string;
}

type SampleDefinition = SampleEvent | SampleOngoing;

const TIME_ZONE = "America/New_York";

const definitions: SampleDefinition[] = [
  {
    id: "sample-creek-cleanup",
    kind: "event",
    title: "Saturday Creek Cleanup",
    summary: "Pull litter and invasive plants along a neighborhood creek trail.",
    description:
      "Join a small crew to clear litter from the creek banks and remove invasive privet along the trail. Gloves, grabbers and bags are provided. Wear closed-toe shoes you don't mind getting muddy.",
    category: "environment",
    tags: ["Outdoors", "Group friendly"],
    dayOffset: 2,
    start: "09:00",
    durationMinutes: 150,
    organizer: "Oak Hollow Trail Friends",
    venueName: "Oak Hollow Park",
    city: "Roswell",
    zip: "30075",
    lat: 34.0461,
    lng: -84.3802,
    minAge: 12,
    maxAge: null,
    ageNote: "Volunteers under 16 must come with a parent or guardian.",
  },
  {
    id: "sample-food-pantry-sort",
    kind: "event",
    title: "Food Pantry Sorting Shift",
    summary: "Sort donated groceries and pack weekend food bags for families.",
    description:
      "Help sort and shelve donated food, check expiration dates, and pack weekend meal bags for local families. This is an indoor, fast-paced shift that works well for friends signing up together.",
    category: "hunger",
    tags: ["Indoors", "Group friendly"],
    dayOffset: 1,
    start: "16:00",
    durationMinutes: 120,
    organizer: "Northside Neighbors Pantry",
    venueName: "Maple Street Community Center",
    city: "Alpharetta",
    zip: "30009",
    lat: 34.0752,
    lng: -84.2941,
    minAge: 14,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-reading-buddies",
    kind: "event",
    title: "Reading Buddies for Elementary Students",
    summary: "Read one-on-one with K–2 students at an after-school program.",
    description:
      "Spend an afternoon reading picture books and early readers with young students. Training is provided at the start of the session. Great for students interested in teaching.",
    category: "education",
    tags: ["Indoors", "Recurring"],
    dayOffset: 3,
    start: "15:30",
    durationMinutes: 90,
    organizer: "Bright Pages Literacy Project",
    venueName: "Willow Branch Library Room",
    city: "Johns Creek",
    zip: "30097",
    lat: 34.0291,
    lng: -84.1532,
    minAge: 15,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-shelter-dog-walk",
    kind: "event",
    title: "Shelter Dog Walking & Enrichment",
    summary: "Walk adoptable dogs and help with simple enrichment activities.",
    description:
      "Take adoptable dogs on short walks, refill water bowls, and help prepare enrichment toys. A short safety orientation is included before your first walk.",
    category: "animals",
    tags: ["Outdoors"],
    dayOffset: 5,
    start: "10:00",
    durationMinutes: 120,
    organizer: "Second Chance Paws Rescue",
    venueName: "Second Chance Paws Adoption Center",
    city: "Milton",
    zip: "30004",
    lat: 34.1385,
    lng: -84.3006,
    minAge: 16,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-senior-tech-help",
    kind: "event",
    title: "Tech Help Hour for Seniors",
    summary: "Help older adults with phones, tablets and video calls.",
    description:
      "Pair up with older adults to answer questions about smartphones, tablets, email and video calling. Patience matters more than tech expertise.",
    category: "seniors",
    tags: ["Indoors"],
    dayOffset: 6,
    start: "13:00",
    durationMinutes: 90,
    organizer: "Golden Years Connect",
    venueName: "Cedar Ridge Senior Center",
    city: "Sandy Springs",
    zip: "30350",
    lat: 33.9819,
    lng: -84.3389,
    minAge: null,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-community-garden",
    kind: "event",
    title: "Community Garden Workday",
    summary: "Weed, mulch and harvest vegetables that go to a local pantry.",
    description:
      "Help maintain raised beds in a community garden. Harvested produce is donated to a nearby food pantry. Bring water and sun protection.",
    category: "environment",
    tags: ["Outdoors", "Family friendly"],
    dayOffset: 8,
    start: "08:30",
    durationMinutes: 180,
    organizer: "Greenway Growers Collective",
    venueName: "Sunflower Lane Community Garden",
    city: "Alpharetta",
    zip: "30005",
    lat: 34.0912,
    lng: -84.2246,
    minAge: null,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-blood-drive-greeter",
    kind: "event",
    title: "Blood Drive Greeter & Canteen Helper",
    summary: "Welcome donors and serve snacks at a community blood drive.",
    description:
      "Greet donors, help with check-in flow, and keep the canteen stocked with snacks and drinks after donation. No medical experience needed.",
    category: "health",
    tags: ["Indoors"],
    dayOffset: 9,
    start: "11:00",
    durationMinutes: 180,
    organizer: "Lifeline Community Drives",
    venueName: "Riverbend Church Fellowship Hall",
    city: "Roswell",
    zip: "30076",
    lat: 34.0311,
    lng: -84.3201,
    minAge: 16,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-coat-drive",
    kind: "event",
    title: "Winter Coat Drive Sorting",
    summary: "Sort, size and hang donated coats before a free distribution day.",
    description:
      "Sort donated coats by size, check for damage, and hang them on racks for the upcoming distribution day. Families and student groups are welcome.",
    category: "community",
    tags: ["Indoors", "Family friendly", "Group friendly"],
    dayOffset: 12,
    start: "10:00",
    durationMinutes: 120,
    organizer: "Warm Hands Coalition",
    venueName: "Brookside Recreation Center",
    city: "Johns Creek",
    zip: "30022",
    lat: 34.0302,
    lng: -84.2411,
    minAge: 10,
    maxAge: null,
    ageNote: "Volunteers under 14 must be accompanied by an adult.",
  },
  {
    id: "sample-math-tutoring",
    kind: "event",
    title: "Middle School Math Tutoring",
    summary: "Help 6th–8th graders with homework at a weekly tutoring night.",
    description:
      "Work with small groups of middle schoolers on math homework. Tutors should be comfortable with pre-algebra. Sessions run weekly; sign up for one or several.",
    category: "education",
    tags: ["Indoors", "Recurring"],
    dayOffset: 14,
    start: "18:00",
    durationMinutes: 90,
    organizer: "Bright Pages Literacy Project",
    venueName: "Pinecrest Learning Hub",
    city: "Duluth",
    zip: "30096",
    lat: 33.9761,
    lng: -84.1502,
    minAge: 15,
    maxAge: 19,
    ageNote: "Open to high school students only.",
  },
  {
    id: "sample-meal-packing",
    kind: "event",
    title: "Holiday Meal Kit Packing",
    summary: "Assemble holiday meal kits on a packing line.",
    description:
      "Work on an assembly line packing holiday meal kits for families. Shifts are high-energy and music is encouraged.",
    category: "hunger",
    tags: ["Indoors", "Group friendly"],
    dayOffset: 18,
    start: "09:00",
    durationMinutes: 180,
    organizer: "Northside Neighbors Pantry",
    venueName: "Northside Neighbors Warehouse",
    city: "Cumming",
    zip: "30041",
    lat: 34.1931,
    lng: -84.1012,
    minAge: null,
    maxAge: null,
    ageNote: null,
  },
  {
    id: "sample-adult-river-survey",
    kind: "event",
    title: "River Water Quality Survey",
    summary: "Collect water samples and record readings along the river.",
    description:
      "Collect water samples, record temperature and clarity readings, and log data for a citizen-science project. Involves wading near the riverbank.",
    category: "environment",
    tags: ["Outdoors"],
    dayOffset: 22,
    start: "08:00",
    durationMinutes: 240,
    organizer: "Clearwater Watch",
    venueName: "Riverside Boat Launch",
    city: "Sandy Springs",
    zip: "30328",
    lat: 33.9425,
    lng: -84.3958,
    minAge: 18,
    maxAge: null,
    ageNote: "Adults only due to water safety requirements.",
  },
  {
    id: "sample-park-mural",
    kind: "event",
    title: "Park Pavilion Mural Painting",
    summary: "Help paint a community-designed mural at a neighborhood park.",
    description:
      "Help fill in a community-designed mural on a park pavilion. No art experience required; artists will outline the design ahead of time.",
    category: "community",
    tags: ["Outdoors", "Family friendly"],
    dayOffset: 4,
    start: "13:00",
    durationMinutes: 180,
    organizer: "Canvas Commons",
    venueName: "Hickory Bend Park",
    city: "Marietta",
    zip: "30062",
    lat: 34.0103,
    lng: -84.4649,
    minAge: null,
    maxAge: null,
    ageNote: null,
    isCancelled: true,
  },
  {
    id: "sample-adopt-a-stream",
    kind: "event",
    title: "Adopt-a-Stream Training Day",
    summary: "Learn how to monitor stream health in a hands-on training.",
    description:
      "A half-day training covering stream monitoring basics: sampling, macroinvertebrate identification and data entry. Participants can join future monitoring days.",
    category: "environment",
    tags: ["Outdoors", "Training"],
    dayOffset: 40,
    start: "09:30",
    durationMinutes: 210,
    organizer: "Clearwater Watch",
    venueName: "Fernbrook Nature Pavilion",
    city: "Alpharetta",
    zip: "30004",
    lat: 34.1312,
    lng: -84.2795,
    minAge: 13,
    maxAge: null,
    ageNote: "Volunteers under 18 need a parent or guardian waiver.",
  },
  {
    id: "sample-shelter-weekend-enrichment",
    kind: "ongoing",
    title: "Weekend Shelter Enrichment Helper",
    summary: "Make enrichment toys and socialize cats at an adoption center.",
    description:
      "Help staff prepare puzzle feeders and enrichment toys, tidy the cat rooms, and spend quiet time socializing shy cats so they're ready for adoption. Volunteers pick their own weekend shifts after a one-time orientation.",
    category: "animals",
    tags: ["Indoors", "Recurring"],
    schedule: "Saturdays and Sundays, 1:00–3:00 PM",
    organizer: "Second Chance Paws Rescue",
    venueName: "Second Chance Paws Adoption Center",
    city: "Milton",
    zip: "30004",
    lat: 34.1385,
    lng: -84.3006,
    minAge: 14,
    maxAge: null,
    ageNote: "Volunteers under 16 must volunteer with a parent or guardian.",
  },
  {
    id: "sample-pantry-shelf-stocker",
    kind: "ongoing",
    title: "Food Pantry Shelf Stocker",
    summary: "Stock shelves and help shoppers at a client-choice food pantry.",
    description:
      "Restock pantry shelves, check dates on donated items, and help shoppers find what they need. Shifts run most weekday mornings; sign up for as many as fit your schedule.",
    category: "hunger",
    tags: ["Indoors", "Recurring"],
    schedule: "Weekly shifts, Tuesday–Saturday mornings",
    organizer: "Northside Neighbors Pantry",
    venueName: "Maple Street Community Center",
    city: "Alpharetta",
    zip: "30009",
    lat: 34.0752,
    lng: -84.2941,
    minAge: 16,
    maxAge: null,
    ageNote: "Volunteers under 18 need a signed parent waiver.",
  },
  {
    id: "sample-library-homework-help",
    kind: "ongoing",
    title: "Library Homework Help Volunteer",
    summary: "Help elementary students with homework at a library drop-in table.",
    description:
      "Sit at a drop-in homework table and help younger students with reading, spelling and math practice. No teaching experience needed; a short training is provided.",
    category: "education",
    tags: ["Indoors", "Recurring"],
    schedule: "Weekday afternoons during the school year",
    organizer: "Bright Pages Literacy Project",
    venueName: "Willow Branch Library Room",
    city: "Johns Creek",
    zip: "30097",
    lat: 34.0291,
    lng: -84.1532,
    minAge: null,
    maxAge: null,
    ageNote: null,
  },
];

export const SAMPLE_EVENT_IDS = definitions.map((d) => d.id);

/** Date-independent fields, for page metadata. */
export function sampleEventInfo(id: string): { title: string; summary: string } | null {
  const d = definitions.find((d) => d.id === id);
  return d ? { title: d.title, summary: d.summary } : null;
}

/** Builds the sample listings, with event dates relative to `todayKey` ("YYYY-MM-DD"). */
export function buildSampleEvents(todayKey: string): Opportunity[] {
  const shared = (id: string, isCancelled: boolean | undefined) => ({
    imageUrl: null,
    timeZone: TIME_ZONE,
    address: null,
    signupUrl: `https://example.org/volunlocate-sample/${id}`,
    sourceUrl: null,
    collectionMethod: "sample" as const,
    isCancelled: isCancelled ?? false,
    // Samples are fictional, so they are never marked as verified.
    lastVerifiedAt: null,
  });

  return definitions.map((def) => {
    if (def.kind === "ongoing") {
      const { isCancelled, ...rest } = def;
      return { ...rest, ...shared(def.id, isCancelled) };
    }
    const { dayOffset, start, durationMinutes, isCancelled, ...rest } = def;
    const startsAt = zonedTime(addDays(todayKey, dayOffset), start, TIME_ZONE);
    const endsAt =
      durationMinutes === null ? null : new Date(startsAt.getTime() + durationMinutes * 60_000);
    return {
      ...rest,
      ...shared(def.id, isCancelled),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt?.toISOString() ?? null,
    };
  });
}
