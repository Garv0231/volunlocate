// Time zone helpers built on Intl, so dates always render in the event's
// local time (America/New_York) no matter where the browser is.

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

function zonedParts(date: Date, timeZone: string) {
  const parts: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(date)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return parts as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;
}

// Offset of the zone from UTC at the given instant, in milliseconds.
function zoneOffsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Calendar date in the zone as "YYYY-MM-DD". */
export function dateKey(date: Date, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The instant when the wall-clock time `key` + `time` ("HH:MM") occurs in the zone. */
export function zonedTime(key: string, time: string, timeZone: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes so the offset is taken on the right side of a DST change.
  let ts = wallAsUtc - zoneOffsetMs(new Date(wallAsUtc), timeZone);
  ts = wallAsUtc - zoneOffsetMs(new Date(ts), timeZone);
  return new Date(ts);
}

export function formatDate(date: Date, timeZone: string): string {
  return date.toLocaleDateString("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatLongDate(date: Date, timeZone: string): string {
  return date.toLocaleDateString("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatMonthDay(date: Date, timeZone: string): { month: string; day: string } {
  return {
    month: date.toLocaleDateString("en-US", { timeZone, month: "short" }),
    day: date.toLocaleDateString("en-US", { timeZone, day: "numeric" }),
  };
}

/** "9:00 AM" (ICU may put a narrow no-break space before AM/PM; normalize it). */
function formatClock(date: Date, timeZone: string): string {
  return date
    .toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" })
    .replace(/\s/g, " ");
}

/** "9:00 – 11:30 AM", "11:00 AM – 1:00 PM", or "9:00 AM" when there is no end. */
export function formatTimeRange(start: Date, end: Date | null, timeZone: string): string {
  const startText = formatClock(start, timeZone);
  if (!end) return startText;
  const endText = formatClock(end, timeZone);
  const samePeriod =
    startText.slice(-2) === endText.slice(-2) &&
    dateKey(start, timeZone) === dateKey(end, timeZone);
  return `${samePeriod ? startText.slice(0, -3) : startText} – ${endText}`;
}
