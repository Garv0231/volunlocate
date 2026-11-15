import { addDays, dateKey, weekday as weekdayOf, zonedTime } from "@/lib/time";

// Reading dates and times the way official pages write them. Sources often leave
// the year out ("Sat Nov 21"), so the year is inferred and, wherever the source
// also names the weekday, checked against it: a date that lands on the wrong
// weekday is rejected rather than guessed.

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const WEEKDAY_RE = "sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?";

export function monthIndex(name: string): number | null {
  const key = name.toLowerCase().slice(0, 3);
  const i = MONTHS.findIndex((m) => m.startsWith(key));
  return i >= 0 ? i : null;
}

export function weekdayIndex(name: string): number | null {
  const key = name.toLowerCase().slice(0, 3);
  const i = WEEKDAYS.findIndex((d) => d.startsWith(key));
  return i >= 0 ? i : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The "YYYY-MM-DD" that a month and day without a year refer to.
 * - With a weekday: the date nearest today that falls on that weekday, from a
 *   month back to about a year ahead. The weekday settles the year, since a date
 *   moves a day or two each year. Null when none does: the source's date and
 *   weekday disagree, and that's reported rather than guessed around.
 * - Without one: the first such date from `lookBackDays` before today onward.
 */
export function resolveDate(
  month: number,
  day: number,
  weekday: number | null,
  now: Date,
  timeZone: string,
  lookBackDays = 2,
): string | null {
  const today = dateKey(now, timeZone);
  const year = Number(today.slice(0, 4));
  const keyFor = (y: number) => {
    const key = `${y}-${pad(month + 1)}-${pad(day)}`;
    // Rejects impossible dates such as February 30.
    return new Date(`${key}T12:00:00Z`).toISOString().slice(0, 10) === key ? key : null;
  };
  if (weekday === null) {
    const earliest = addDays(today, -lookBackDays);
    return [year, year + 1].map(keyFor).find((key) => key !== null && key >= earliest) ?? null;
  }
  // From a month back (pages keep recent dates up for a while) to about a year ahead.
  const daysFromToday = (key: string) => (Date.parse(`${key}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000;
  const matches = [year - 1, year, year + 1]
    .map(keyFor)
    .filter((key): key is string => key !== null && weekdayOf(key) === weekday)
    .filter((key) => daysFromToday(key) >= -30 && daysFromToday(key) <= 370)
    .sort((a, b) => Math.abs(daysFromToday(a)) - Math.abs(daysFromToday(b)));
  return matches[0] ?? null;
}

/** "9am", "8:30AM", "12 pm" as "HH:MM", or null. `meridiem` supplies am/pm when the text has none. */
export function parseClock(text: string, meridiem?: "am" | "pm"): string | null {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?m?\.?\s*$/i.exec(text);
  if (!m) return null;
  const half = (m[3]?.toLowerCase() === "a" ? "am" : m[3]?.toLowerCase() === "p" ? "pm" : meridiem) ?? null;
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  if (!half || hour < 1 || hour > 12 || minute > 59) return null;
  if (half === "am" && hour === 12) hour = 0;
  if (half === "pm" && hour !== 12) hour += 12;
  return `${pad(hour)}:${pad(minute)}`;
}

/** "9am-12pm", "8:30AM-12PM", "10 – 11:15AM" as ["HH:MM", "HH:MM"]; null unless both ends are clear and in order. */
export function parseTimeRange(text: string): [string, string] | null {
  const parts = text.replace(/[\u2010-\u2015\u2212]|\bto\b/gi, "-").split("-");
  if (parts.length !== 2) return null;
  const endHalf = /p\.?m?\.?\s*$/i.test(parts[1]) ? "pm" : /a\.?m?\.?\s*$/i.test(parts[1]) ? "am" : undefined;
  const end = parseClock(parts[1]);
  if (!end) return null;
  // "10 – 11:15AM": the start borrows the end's am/pm, unless that would put it after the end.
  let start = parseClock(parts[0], endHalf);
  if (start && start >= end && endHalf === "pm") start = parseClock(parts[0], "am");
  return start && start < end ? [start, end] : null;
}

export interface DateLine {
  /** "YYYY-MM-DD" for each date on the line, in order. */
  dates: string[];
  time: [string, string] | null;
}

/**
 * A line such as "Saturday, November 14, December 12, and February 20 | 8:30AM-12PM"
 * or "Monday, January 18 | 8:30AM-12PM". Every date must fall on the named weekday;
 * if any doesn't, or nothing can be read, the whole line is null (never partly trusted).
 */
export function parseDateLine(line: string, now: Date, timeZone: string): DateLine | null {
  const [left, right] = line.split("|").map((s) => s.trim());
  const head = new RegExp(`^(${WEEKDAY_RE})s?\\b[,:]?\\s*(.+)$`, "i").exec(left ?? "");
  if (!head) return null;
  const weekday = weekdayIndex(head[1]);
  const dates: string[] = [];
  let month: number | null = null;
  const item = new RegExp(`(?:(${MONTH_RE})\\.?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|:)`, "gi");
  let rest = head[2];
  for (let m = item.exec(rest); m; m = item.exec(rest)) {
    if (m[1]) month = monthIndex(m[1]);
    if (month === null) return null;
    const key = resolveDate(month, Number(m[2]), weekday, now, timeZone);
    if (!key) return null;
    dates.push(key);
  }
  rest = rest.replace(item, "").replace(/\b(and|&)\b|[,\s]/gi, "");
  // Anything left over (a year, an unknown word) means the line isn't what we think it is.
  if (dates.length === 0 || rest.length > 0) return null;
  return { dates, time: right ? parseTimeRange(right) : null };
}

/** Start and end instants for a local date and clock times. */
export function zonedRange(date: string, time: [string, string], timeZone: string): { startsAt: string; endsAt: string } {
  return { startsAt: zonedTime(date, time[0], timeZone).toISOString(), endsAt: zonedTime(date, time[1], timeZone).toISOString() };
}

/** A whole local day, for events whose time isn't known. */
export function zonedDay(date: string, timeZone: string): { startsAt: string; endsAt: string } {
  return zonedRange(date, ["00:00", "23:59"], timeZone);
}

export { MONTH_RE, WEEKDAY_RE };
