import { site } from "@/config/site";

// Volunteer-hour log: self-reported entries kept only in this browser. Everything
// here is pure (no storage, no DOM) so it can be tested directly; the hook in
// src/hooks/use-hour-log.ts handles localStorage.

export const HOURS_STORAGE_KEY = `${site.storageKeyPrefix}:hours:v1`;
/** Unreadable stored data is copied here before anything can overwrite it. */
export const HOURS_RECOVERY_KEY = `${site.storageKeyPrefix}:hours:v1:unreadable`;
const STORAGE_VERSION = 1;
const BACKUP_KIND = "volunlocate-volunteer-hours";
const BACKUP_VERSION = 1;

export const HOUR_LIMITS = {
  organization: 100,
  activity: 200,
  notes: 1000,
  /** Hours in one entry. Longer service should be logged per day. */
  maxHoursPerEntry: 24,
  maxEntries: 5000,
  maxGoal: 10000,
  /** Earliest date accepted for an entry. */
  minDate: "2000-01-01",
  /** Largest backup file accepted for restore, in characters. */
  maxBackupLength: 5_000_000,
} as const;

export type GoalPeriod = "all" | "year";

export interface HourGoal {
  hours: number;
  /** Count all logged hours, or only this calendar year's. */
  period: GoalPeriod;
}

export interface HourEntry {
  id: string;
  /** The day the service happened, "YYYY-MM-DD". */
  date: string;
  organization: string;
  activity: string;
  /** In quarter-hour steps, 0.25–24. */
  hours: number;
  /** Optional; "" when empty. */
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface HourLog {
  entries: HourEntry[];
  goal: HourGoal | null;
}

export const EMPTY_LOG: HourLog = { entries: [], goal: null };

// ---------------------------------------------------------------------------
// Text, dates and hours
// ---------------------------------------------------------------------------

/** Single-line text: control characters removed, whitespace collapsed, trimmed. */
function cleanLine(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Multi-line notes: newlines kept (normalized to \n), other control characters removed. */
function cleanNotes(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ")
    .trim();
}

/** Whether a string is a real calendar date in "YYYY-MM-DD" form (rejects e.g. 2026-02-31). */
export function isDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [y, m, d] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function isQuarterHour(value: number): boolean {
  return Math.abs(value * 4 - Math.round(value * 4)) < 1e-9;
}

/** Parses an hours value typed by the user ("2", "1.5", ".75") or a number. Null if not a number. */
export function parseHoursInput(input: string | number): number | null {
  if (typeof input === "number") return Number.isFinite(input) ? input : null;
  const text = input.trim();
  if (!/^(\d{1,4}(\.\d{0,4})?|\.\d{1,4})$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function hoursProblem(hours: number | null, max: number): string | null {
  if (hours === null) return "Enter the number of hours, like 2 or 1.5.";
  if (hours <= 0) return "Hours must be more than 0.";
  if (hours > max) return `Enter at most ${max} hours.`;
  if (!isQuarterHour(hours)) return "Use quarter-hour steps, like 1.25, 1.5 or 1.75.";
  return null;
}

/** "12.5", "1,250", "0.25": hours for display, without unnecessary decimals. */
export function formatHours(hours: number): string {
  return hours.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** "Oct 23, 2026" for a "YYYY-MM-DD" key, independent of the browser's time zone. */
export function formatEntryDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// Entry input
// ---------------------------------------------------------------------------

export interface EntryInput {
  date: string;
  organization: string;
  activity: string;
  hours: string | number;
  notes: string;
}

export type EntryFields = Pick<HourEntry, "date" | "organization" | "activity" | "hours" | "notes">;
export type EntryErrors = Partial<Record<keyof EntryInput, string>>;

/** Validates and cleans form input. `today` ("YYYY-MM-DD") is the latest allowed date. */
export function validateEntryInput(
  input: EntryInput,
  today: string,
): { ok: true; value: EntryFields } | { ok: false; errors: EntryErrors } {
  const errors: EntryErrors = {};
  const organization = cleanLine(input.organization);
  const activity = cleanLine(input.activity);
  const notes = cleanNotes(input.notes);
  const date = input.date.trim();
  const hours = parseHoursInput(input.hours);

  if (!organization) errors.organization = "Enter the organization you volunteered with.";
  else if (organization.length > HOUR_LIMITS.organization) {
    errors.organization = `Keep it under ${HOUR_LIMITS.organization} characters.`;
  }
  if (!activity) errors.activity = "Describe what you did, like “Sorted food donations”.";
  else if (activity.length > HOUR_LIMITS.activity) errors.activity = `Keep it under ${HOUR_LIMITS.activity} characters.`;
  if (!isDateKey(date)) errors.date = "Enter a valid date.";
  else if (date > today) errors.date = "The date can't be in the future.";
  else if (date < HOUR_LIMITS.minDate) errors.date = "Enter a date in 2000 or later.";
  const hoursError = hoursProblem(hours, HOUR_LIMITS.maxHoursPerEntry);
  if (hoursError) errors.hours = hoursError;
  if (notes.length > HOUR_LIMITS.notes) errors.notes = `Keep notes under ${HOUR_LIMITS.notes} characters.`;

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { date, organization, activity, hours: hours!, notes } };
}

export function newEntryId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEntry(fields: EntryFields, now: Date, id: string = newEntryId()): HourEntry {
  const stamp = now.toISOString();
  return { id, ...fields, createdAt: stamp, updatedAt: stamp };
}

/**
 * An existing entry with the same date, organization, activity and hours (ignoring
 * letter case): probably an accidental double submission.
 */
export function findDuplicate(entries: HourEntry[], fields: EntryFields, excludeId?: string): HourEntry | null {
  const same = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "accent" }) === 0;
  return (
    entries.find(
      (e) =>
        e.id !== excludeId &&
        e.date === fields.date &&
        e.hours === fields.hours &&
        same(e.organization, fields.organization) &&
        same(e.activity, fields.activity),
    ) ?? null
  );
}

export function addEntry(log: HourLog, entry: HourEntry): HourLog {
  if (log.entries.length >= HOUR_LIMITS.maxEntries) {
    throw new Error(`You can keep up to ${HOUR_LIMITS.maxEntries} entries.`);
  }
  return { ...log, entries: [...log.entries, entry] };
}

/** Replaces the entry with the same id, keeping its creation time. Unknown ids change nothing. */
export function updateEntry(log: HourLog, id: string, fields: EntryFields, now: Date): HourLog {
  return {
    ...log,
    entries: log.entries.map((e) => (e.id === id ? { ...e, ...fields, updatedAt: now.toISOString() } : e)),
  };
}

export function removeEntry(log: HourLog, id: string): HourLog {
  return { ...log, entries: log.entries.filter((e) => e.id !== id) };
}

export type SortOrder = "newest" | "oldest";

/** By service date, then by when the entry was added; newest first by default. */
export function sortEntries(entries: HourEntry[], order: SortOrder = "newest"): HourEntry[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return order === "newest" ? sorted.reverse() : sorted;
}

// ---------------------------------------------------------------------------
// Totals and goal
// ---------------------------------------------------------------------------

export interface HourTotals {
  month: number;
  year: number;
  all: number;
}

/** Totals for the month and year containing `today` ("YYYY-MM-DD"), and all time. Exact in quarter hours. */
export function hourTotals(entries: HourEntry[], today: string): HourTotals {
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  let all = 0;
  let inYear = 0;
  let inMonth = 0;
  for (const e of entries) {
    const quarters = Math.round(e.hours * 4);
    all += quarters;
    if (e.date.startsWith(year)) inYear += quarters;
    if (e.date.startsWith(month)) inMonth += quarters;
  }
  return { month: inMonth / 4, year: inYear / 4, all: all / 4 };
}

export function validateGoalInput(
  input: string | number,
  period: GoalPeriod,
): { ok: true; value: HourGoal } | { ok: false; error: string } {
  const hours = parseHoursInput(input);
  if (hours === null) return { ok: false, error: "Enter a goal in hours, like 40." };
  if (hours < 1) return { ok: false, error: "Set a goal of at least 1 hour." };
  if (hours > HOUR_LIMITS.maxGoal) return { ok: false, error: `Set a goal of at most ${HOUR_LIMITS.maxGoal} hours.` };
  if (!isQuarterHour(hours)) return { ok: false, error: "Use whole or quarter hours, like 40 or 12.5." };
  if (period !== "all" && period !== "year") return { ok: false, error: "Choose what the goal counts." };
  return { ok: true, value: { hours, period } };
}

export interface GoalProgress {
  goal: HourGoal;
  logged: number;
  remaining: number;
  /** 0–100, for the progress bar. */
  percent: number;
  reached: boolean;
}

export function goalProgress(goal: HourGoal | null, totals: HourTotals): GoalProgress | null {
  if (!goal) return null;
  const logged = goal.period === "year" ? totals.year : totals.all;
  return {
    goal,
    logged,
    remaining: Math.max(0, goal.hours - logged),
    percent: Math.min(100, Math.round((logged / goal.hours) * 100)),
    reached: logged >= goal.hours,
  };
}

// ---------------------------------------------------------------------------
// Reading stored data and backups
// ---------------------------------------------------------------------------

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A stored or imported entry, checked field by field. Returns why it's invalid, or the entry. */
export function readEntry(value: unknown): { entry: HourEntry } | { problem: string } {
  if (!isRecord(value)) return { problem: "isn't an object" };
  const { id, date, organization, activity, hours, notes, createdAt, updatedAt } = value;
  if (typeof id !== "string" || !id.trim() || id.length > 100) return { problem: "has no valid id" };
  if (typeof date !== "string" || !isDateKey(date) || date < HOUR_LIMITS.minDate) return { problem: "has an invalid date" };
  if (typeof organization !== "string" || !cleanLine(organization) || organization.length > HOUR_LIMITS.organization) {
    return { problem: "has an invalid organization" };
  }
  if (typeof activity !== "string" || !cleanLine(activity) || activity.length > HOUR_LIMITS.activity) {
    return { problem: "has an invalid activity" };
  }
  if (typeof hours !== "number" || hoursProblem(hours, HOUR_LIMITS.maxHoursPerEntry)) return { problem: "has invalid hours" };
  if (notes !== undefined && (typeof notes !== "string" || notes.length > HOUR_LIMITS.notes)) {
    return { problem: "has invalid notes" };
  }
  if (typeof createdAt !== "string" || !ISO_TIMESTAMP.test(createdAt)) return { problem: "has an invalid creation time" };
  if (typeof updatedAt !== "string" || !ISO_TIMESTAMP.test(updatedAt)) return { problem: "has an invalid update time" };
  return {
    entry: {
      id,
      date,
      organization: cleanLine(organization),
      activity: cleanLine(activity),
      hours,
      notes: typeof notes === "string" ? cleanNotes(notes) : "",
      createdAt,
      updatedAt,
    },
  };
}

function readGoal(value: unknown): HourGoal | null | undefined {
  if (value === null || value === undefined) return null;
  if (!isRecord(value)) return undefined;
  const result = validateGoalInput(typeof value.hours === "number" ? value.hours : NaN, value.period as GoalPeriod);
  return result.ok ? result.value : undefined;
}

export interface StoredLogResult {
  log: HourLog;
  /** "unreadable": nothing could be read; "partial": some entries (or the goal) were skipped. */
  problem: "unreadable" | "partial" | null;
  skipped: number;
}

/**
 * Reads what's in localStorage. Never throws: unreadable data becomes an empty log
 * and invalid entries are skipped, with `problem` set so the UI can say so (and
 * the hook can keep a recovery copy before anything is written).
 */
export function parseStoredLog(raw: string | null): StoredLogResult {
  if (raw === null || raw === "") return { log: EMPTY_LOG, problem: null, skipped: 0 };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { log: EMPTY_LOG, problem: "unreadable", skipped: 0 };
  }
  if (!isRecord(value) || value.version !== STORAGE_VERSION || !Array.isArray(value.entries)) {
    return { log: EMPTY_LOG, problem: "unreadable", skipped: 0 };
  }
  const entries: HourEntry[] = [];
  const ids = new Set<string>();
  let skipped = 0;
  for (const item of value.entries.slice(0, HOUR_LIMITS.maxEntries)) {
    const result = readEntry(item);
    if ("entry" in result && !ids.has(result.entry.id)) {
      ids.add(result.entry.id);
      entries.push(result.entry);
    } else {
      skipped++;
    }
  }
  skipped += Math.max(0, value.entries.length - HOUR_LIMITS.maxEntries);
  const goal = readGoal(value.goal);
  const goalSkipped = goal === undefined;
  return {
    log: { entries, goal: goal ?? null },
    problem: skipped || goalSkipped ? "partial" : null,
    skipped,
  };
}

export function serializeLog(log: HourLog): string {
  return JSON.stringify({ version: STORAGE_VERSION, entries: log.entries, goal: log.goal });
}

/** A JSON backup file's contents. */
export function createBackup(log: HourLog, now: Date): string {
  return `${JSON.stringify(
    {
      kind: BACKUP_KIND,
      version: BACKUP_VERSION,
      app: site.name,
      exportedAt: now.toISOString(),
      note: "Self-reported volunteer hours exported from this browser. Not verified by any organization.",
      goal: log.goal,
      entries: sortEntries(log.entries, "oldest"),
    },
    null,
    2,
  )}\n`;
}

export type BackupResult = { ok: true; log: HourLog; exportedAt: string | null } | { ok: false; error: string };

/**
 * Reads a backup file strictly: if anything in it is invalid, nothing is restored.
 * Never throws.
 */
export function parseBackup(text: string): BackupResult {
  if (text.length > HOUR_LIMITS.maxBackupLength) return { ok: false, error: "This file is too large to be a backup." };
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return { ok: false, error: "This file isn't a valid backup (it isn't JSON)." };
  }
  if (!isRecord(value) || value.kind !== BACKUP_KIND) {
    return { ok: false, error: `This file isn't a ${site.name} volunteer-hours backup.` };
  }
  if (value.version !== BACKUP_VERSION) {
    return { ok: false, error: "This backup was made by a different version and can't be restored here." };
  }
  if (!Array.isArray(value.entries)) return { ok: false, error: "This backup has no list of entries." };
  if (value.entries.length > HOUR_LIMITS.maxEntries) {
    return { ok: false, error: `This backup has more than ${HOUR_LIMITS.maxEntries} entries.` };
  }
  const entries: HourEntry[] = [];
  const ids = new Set<string>();
  for (const [i, item] of value.entries.entries()) {
    const result = readEntry(item);
    if ("problem" in result) return { ok: false, error: `Entry ${i + 1} in this backup ${result.problem}, so nothing was restored.` };
    if (ids.has(result.entry.id)) return { ok: false, error: `Entry ${i + 1} in this backup is a duplicate, so nothing was restored.` };
    ids.add(result.entry.id);
    entries.push(result.entry);
  }
  const goal = readGoal(value.goal);
  if (goal === undefined) return { ok: false, error: "This backup's goal isn't valid, so nothing was restored." };
  const exportedAt = typeof value.exportedAt === "string" && ISO_TIMESTAMP.test(value.exportedAt) ? value.exportedAt : null;
  return { ok: true, log: { entries, goal }, exportedAt };
}

export type RestorePlan =
  | { ok: false; error: string }
  | {
      ok: true;
      next: HourLog;
      exportedAt: string | null;
      incoming: number;
      /** What would be replaced. */
      current: { entries: number; hasGoal: boolean };
      /** True when restoring would replace existing entries or a goal. */
      needsConfirmation: boolean;
    };

/** Validates a backup against the current log. Nothing is written until the caller confirms. */
export function planRestore(current: HourLog, text: string): RestorePlan {
  const parsed = parseBackup(text);
  if (!parsed.ok) return parsed;
  const hasGoal = current.goal !== null;
  return {
    ok: true,
    next: parsed.log,
    exportedAt: parsed.exportedAt,
    incoming: parsed.log.entries.length,
    current: { entries: current.entries.length, hasGoal },
    needsConfirmation: current.entries.length > 0 || hasGoal,
  };
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * One CSV field (RFC 4180): quoted when it contains a comma, quote, newline or
 * leading/trailing space, with quotes doubled. Text that a spreadsheet would run
 * as a formula (starting with = + - @ or a tab) is prefixed with an apostrophe.
 */
export function csvField(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV of all entries, oldest first, with CRLF line endings. */
export function entriesToCsv(entries: HourEntry[]): string {
  const rows: (string | number)[][] = [["Date", "Organization", "Activity", "Hours", "Notes"]];
  for (const e of sortEntries(entries, "oldest")) {
    rows.push([e.date, e.organization, e.activity, e.hours, e.notes]);
  }
  return `${rows.map((row) => row.map(csvField).join(",")).join("\r\n")}\r\n`;
}

/** "volunlocate-hours-2026-10-23.csv" */
export function exportFileName(today: string, extension: "csv" | "json"): string {
  const base = site.storageKeyPrefix.replace(/[^a-z0-9-]/gi, "") || "volunteer";
  return `${base}-hours-${today}${extension === "json" ? "-backup" : ""}.${extension}`;
}
