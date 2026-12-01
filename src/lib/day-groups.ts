import { addDays, dateKey, weekday } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// Headings for a list that's already in date order (Explore's "Soonest first", the
// Saved list): consecutive dated events on the same day share a heading, and
// ongoing roles, which have no date, come last under their own. Grouping never
// reorders anything; it only marks where one day ends and the next begins.

export type DayGroup<T> =
  | { kind: "day"; key: string; heading: DayHeading; items: T[] }
  | { kind: "ongoing"; key: "ongoing"; items: T[] };

export interface DayHeading {
  /** "Today", "Tomorrow", "This Saturday" or "Saturday, December 12". */
  title: string;
  /** For the large date marker: "SAT", "12", "DEC". */
  weekday: string;
  day: string;
  month: string;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** The heading for a calendar day ("YYYY-MM-DD"), relative to today when it's close. */
export function dayHeading(key: string, today: string): DayHeading {
  const [, m, d] = key.split("-").map(Number);
  const name = WEEKDAYS[weekday(key)];
  const month = MONTHS[m - 1];
  let title = `${name}, ${month} ${d}`;
  if (key === today) title = "Today";
  else if (key === addDays(today, 1)) title = "Tomorrow";
  else if (key > today && key <= addDays(today, 6)) title = `This ${name}`;
  return { title, weekday: name.slice(0, 3), day: String(d), month: month.slice(0, 3) };
}

/**
 * Groups items by the day their event starts, in the order given. An event that's
 * already under way (it started on an earlier day and hasn't ended) is listed under
 * today. `pick` reads the listing out of each item.
 */
export function groupByDay<T>(items: T[], pick: (item: T) => Opportunity, now: Date, timeZone: string): DayGroup<T>[] {
  const today = dateKey(now, timeZone);
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const event = pick(item);
    const last = groups.at(-1);
    if (event.kind === "ongoing") {
      if (last?.kind === "ongoing") last.items.push(item);
      else groups.push({ kind: "ongoing", key: "ongoing", items: [item] });
      continue;
    }
    const started = dateKey(new Date(event.startsAt), event.timeZone);
    const key = started < today ? today : started;
    if (last?.kind === "day" && last.key === key) last.items.push(item);
    else groups.push({ kind: "day", key, heading: dayHeading(key, today), items: [item] });
  }
  return groups;
}
