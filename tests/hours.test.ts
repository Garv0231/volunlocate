import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  addEntry,
  createBackup,
  createEntry,
  csvField,
  EMPTY_LOG,
  type EntryFields,
  type EntryInput,
  entriesToCsv,
  exportFileName,
  findDuplicate,
  formatEntryDate,
  formatHours,
  goalProgress,
  HOUR_LIMITS,
  type HourEntry,
  type HourLog,
  hourTotals,
  HOURS_RECOVERY_KEY,
  HOURS_STORAGE_KEY,
  isDateKey,
  parseBackup,
  parseHoursInput,
  parseStoredLog,
  planRestore,
  removeEntry,
  serializeLog,
  sortEntries,
  updateEntry,
  validateEntryInput,
  validateGoalInput,
} from "@/lib/hours";
import { createHourStore } from "@/lib/hour-storage";

const TODAY = "2026-10-23";
const NOW = new Date("2026-10-23T15:00:00.000Z");

const fields = (overrides: Partial<EntryFields> = {}): EntryFields => ({
  date: "2026-10-17",
  organization: "North Fulton Community Charities",
  activity: "Sorted food pantry donations",
  hours: 2.5,
  notes: "",
  ...overrides,
});

let seq = 0;
const entry = (overrides: Partial<EntryFields> = {}, created = NOW): HourEntry =>
  createEntry(fields(overrides), created, `id-${++seq}`);

const input = (overrides: Partial<EntryInput> = {}): EntryInput => ({
  date: "2026-10-17",
  organization: "Trees Atlanta",
  activity: "Tree planting",
  hours: "3",
  notes: "",
  ...overrides,
});

describe("storage keys", () => {
  test("follow the site's storage prefix, separate from favorites", () => {
    assert.equal(HOURS_STORAGE_KEY, "volunlocate:hours:v1");
    assert.equal(HOURS_RECOVERY_KEY, "volunlocate:hours:v1:unreadable");
  });
});

describe("entry validation", () => {
  test("accepts a complete entry and cleans whitespace", () => {
    const result = validateEntryInput(
      input({ organization: "  Trees   Atlanta ", activity: "Tree\tplanting ", hours: " 1.75 ", notes: " Brought gloves\r\nLed a team " }),
      TODAY,
    );
    assert.ok(result.ok);
    assert.deepEqual(result.value, {
      date: "2026-10-17",
      organization: "Trees Atlanta",
      activity: "Tree planting",
      hours: 1.75,
      notes: "Brought gloves\nLed a team",
    });
  });

  test("requires organization, activity, a valid date and hours", () => {
    const result = validateEntryInput({ date: "", organization: " ", activity: "", hours: "", notes: "" }, TODAY);
    assert.ok(!result.ok);
    assert.deepEqual(Object.keys(result.errors).sort(), ["activity", "date", "hours", "organization"]);
  });

  test("rejects impossible, future and very old dates", () => {
    for (const date of ["2026-02-31", "2026-13-01", "10/17/2026", "2026-10-24", "1999-12-31"]) {
      const result = validateEntryInput(input({ date }), TODAY);
      assert.ok(!result.ok && result.errors.date, date);
    }
    assert.ok(validateEntryInput(input({ date: TODAY }), TODAY).ok, "today is allowed");
  });

  test("hours must be positive quarter-hour steps up to 24", () => {
    for (const hours of ["0", "-1", "0.1", "1.3", "24.25", "100", "abc", "1e2", "2,5", "Infinity", ""]) {
      const result = validateEntryInput(input({ hours }), TODAY);
      assert.ok(!result.ok && result.errors.hours, hours);
    }
    for (const [hours, expected] of [["0.25", 0.25], [".5", 0.5], ["1.50", 1.5], ["24", 24], [8, 8]] as const) {
      const result = validateEntryInput(input({ hours }), TODAY);
      assert.ok(result.ok, String(hours));
      assert.equal(result.value.hours, expected);
    }
  });

  test("length limits", () => {
    assert.ok(!validateEntryInput(input({ organization: "x".repeat(HOUR_LIMITS.organization + 1) }), TODAY).ok);
    assert.ok(!validateEntryInput(input({ activity: "x".repeat(HOUR_LIMITS.activity + 1) }), TODAY).ok);
    assert.ok(!validateEntryInput(input({ notes: "x".repeat(HOUR_LIMITS.notes + 1) }), TODAY).ok);
  });

  test("helpers: real dates and hour parsing", () => {
    assert.equal(isDateKey("2028-02-29"), true);
    assert.equal(isDateKey("2026-02-29"), false);
    assert.equal(parseHoursInput("2."), 2);
    assert.equal(parseHoursInput(" 1.25 "), 1.25);
    assert.equal(parseHoursInput("1 5"), null);
    assert.equal(parseHoursInput(NaN), null);
  });
});

describe("editing entries", () => {
  test("add, update (keeping its creation time) and delete only the chosen entry", () => {
    const a = entry({ date: "2026-10-01" });
    const b = entry({ date: "2026-10-02" });
    let log: HourLog = addEntry(addEntry(EMPTY_LOG, a), b);
    assert.equal(log.entries.length, 2);
    const later = new Date("2026-10-24T10:00:00.000Z");
    log = updateEntry(log, a.id, fields({ date: "2026-10-01", hours: 4 }), later);
    const updated = log.entries.find((e) => e.id === a.id)!;
    assert.equal(updated.hours, 4);
    assert.equal(updated.createdAt, a.createdAt);
    assert.equal(updated.updatedAt, later.toISOString());
    assert.deepEqual(updateEntry(log, "missing", fields(), later), log, "unknown ids change nothing");
    log = removeEntry(log, a.id);
    assert.deepEqual(log.entries.map((e) => e.id), [b.id]);
  });

  test("the entry cap is enforced", () => {
    const full: HourLog = { goal: null, entries: Array.from({ length: HOUR_LIMITS.maxEntries }, () => entry()) };
    assert.throws(() => addEntry(full, entry()), /up to 5000 entries/);
  });

  test("duplicate submissions are detected, ignoring letter case, but not against the entry being edited", () => {
    const a = entry();
    const dup = fields({ organization: "north fulton community charities", activity: "SORTED FOOD PANTRY DONATIONS" });
    assert.equal(findDuplicate([a], dup)?.id, a.id);
    assert.equal(findDuplicate([a], dup, a.id), null);
    assert.equal(findDuplicate([a], fields({ hours: 3 })), null);
  });

  test("sorted by service date, newest first by default", () => {
    const old = entry({ date: "2026-01-05" });
    const mid1 = entry({ date: "2026-05-05" }, new Date("2026-05-05T10:00:00.000Z"));
    const mid2 = entry({ date: "2026-05-05" }, new Date("2026-05-06T10:00:00.000Z"));
    const recent = entry({ date: "2026-10-20" });
    const list = [mid1, recent, old, mid2];
    assert.deepEqual(sortEntries(list).map((e) => e.id), [recent.id, mid2.id, mid1.id, old.id]);
    assert.deepEqual(sortEntries(list, "oldest").map((e) => e.id), [old.id, mid1.id, mid2.id, recent.id]);
    assert.deepEqual(list.map((e) => e.id), [mid1.id, recent.id, old.id, mid2.id], "the input isn't mutated");
  });
});

describe("totals and goal", () => {
  const entries = [
    entry({ date: "2026-10-02", hours: 1.25 }),
    entry({ date: "2026-10-20", hours: 2.5 }),
    entry({ date: "2026-03-14", hours: 4 }),
    entry({ date: "2025-12-31", hours: 0.25 }),
  ];

  test("month, year and all-time totals, exact in quarter hours", () => {
    assert.deepEqual(hourTotals(entries, TODAY), { month: 3.75, year: 7.75, all: 8 });
    assert.deepEqual(hourTotals([], TODAY), { month: 0, year: 0, all: 0 });
    const many = Array.from({ length: 10 }, () => entry({ hours: 0.25 }));
    assert.equal(hourTotals(many, TODAY).all, 2.5);
  });

  test("goal progress counts all time or this year, and caps the bar at 100%", () => {
    const totals = hourTotals(entries, TODAY);
    assert.equal(goalProgress(null, totals), null);
    const all = goalProgress({ hours: 10, period: "all" }, totals)!;
    assert.deepEqual([all.logged, all.remaining, all.percent, all.reached], [8, 2, 80, false]);
    const year = goalProgress({ hours: 7.75, period: "year" }, totals)!;
    assert.deepEqual([year.logged, year.remaining, year.percent, year.reached], [7.75, 0, 100, true]);
    const over = goalProgress({ hours: 4, period: "all" }, totals)!;
    assert.equal(over.percent, 100);
  });

  test("goal validation", () => {
    assert.deepEqual(validateGoalInput("40", "all"), { ok: true, value: { hours: 40, period: "all" } });
    for (const bad of ["", "0", "0.5", "10001", "1.3", "x"]) assert.ok(!validateGoalInput(bad, "year").ok, bad);
    assert.ok(!validateGoalInput("40", "month" as "all").ok);
  });

  test("formatting", () => {
    assert.equal(formatHours(12.5), "12.5");
    assert.equal(formatHours(1250), "1,250");
    assert.equal(formatHours(0.25), "0.25");
    assert.equal(formatEntryDate("2026-10-23"), "Oct 23, 2026");
  });
});

describe("stored data", () => {
  test("round-trips through storage", () => {
    const log: HourLog = { entries: [entry({ notes: "Line 1\nLine 2" })], goal: { hours: 40, period: "year" } };
    const parsed = parseStoredLog(serializeLog(log));
    assert.equal(parsed.problem, null);
    assert.deepEqual(parsed.log, log);
  });

  test("nothing stored is an empty log, not a problem", () => {
    assert.deepEqual(parseStoredLog(null), { log: EMPTY_LOG, problem: null, skipped: 0 });
  });

  test("unreadable data becomes an empty log flagged as unreadable (never throws)", () => {
    for (const raw of ["{not json", "[]", "42", JSON.stringify({ version: 2, entries: [] }), JSON.stringify({ version: 1 })]) {
      const parsed = parseStoredLog(raw);
      assert.equal(parsed.problem, "unreadable", raw);
      assert.deepEqual(parsed.log, EMPTY_LOG);
    }
  });

  test("invalid entries and duplicate ids are skipped and reported; valid ones are kept", () => {
    const good = entry();
    const raw = JSON.stringify({
      version: 1,
      goal: { hours: -5, period: "all" },
      entries: [good, { ...good }, { ...entry(), hours: 0.1 }, { ...entry(), date: "2026-02-30" }, "nope", { ...entry(), id: 7 }],
    });
    const parsed = parseStoredLog(raw);
    assert.equal(parsed.problem, "partial");
    assert.equal(parsed.skipped, 5);
    assert.deepEqual(parsed.log.entries.map((e) => e.id), [good.id]);
    assert.equal(parsed.log.goal, null);
  });
});

describe("CSV export", () => {
  test("escapes commas, quotes and newlines (RFC 4180)", () => {
    assert.equal(csvField("plain"), "plain");
    assert.equal(csvField("a, b"), '"a, b"');
    assert.equal(csvField('Say "hi"'), '"Say ""hi"""');
    assert.equal(csvField("line 1\nline 2"), '"line 1\nline 2"');
    assert.equal(csvField("ends in space "), '"ends in space "');
    assert.equal(csvField(2.5), "2.5");
  });

  test("text a spreadsheet would run as a formula is neutralized", () => {
    assert.equal(csvField("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
    assert.equal(csvField("+1"), "'+1");
    assert.equal(csvField("-2"), "'-2");
    assert.equal(csvField("@SUM(A1)"), "'@SUM(A1)");
  });

  test("has a header and one row per entry, oldest first, CRLF line endings", () => {
    const csv = entriesToCsv([
      entry({ date: "2026-10-20", organization: "Meals by Grace", activity: "Packed bags, then delivered", hours: 1.5, notes: 'Team "B"\nSunday' }),
      entry({ date: "2026-09-01", organization: "Trees Atlanta", activity: "Planting", hours: 3 }),
    ]);
    assert.equal(
      csv,
      "Date,Organization,Activity,Hours,Notes\r\n" +
        "2026-09-01,Trees Atlanta,Planting,3,\r\n" +
        '2026-10-20,Meals by Grace,"Packed bags, then delivered",1.5,"Team ""B""\nSunday"\r\n',
    );
    assert.equal(entriesToCsv([]), "Date,Organization,Activity,Hours,Notes\r\n", "empty export is just the header");
  });

  test("file names", () => {
    assert.equal(exportFileName(TODAY, "csv"), "volunlocate-hours-2026-10-23.csv");
    assert.equal(exportFileName(TODAY, "json"), "volunlocate-hours-2026-10-23-backup.json");
  });
});

describe("JSON backup and restore", () => {
  const log: HourLog = {
    entries: [entry({ date: "2026-10-20", notes: "Notes, with \"quotes\"\nand lines" }), entry({ date: "2026-01-02", hours: 0.75 })],
    goal: { hours: 50, period: "all" },
  };

  test("a backup restores to the same data", () => {
    const text = createBackup(log, NOW);
    assert.match(text, /"kind": "volunlocate-volunteer-hours"/);
    assert.match(text, /Not verified by any organization/);
    const parsed = parseBackup(text);
    assert.ok(parsed.ok);
    assert.equal(parsed.exportedAt, NOW.toISOString());
    assert.deepEqual(sortEntries(parsed.log.entries), sortEntries(log.entries));
    assert.deepEqual(parsed.log.goal, log.goal);
    assert.ok(parseBackup(`﻿${text}`).ok, "a byte-order mark is tolerated");
  });

  test("anything invalid rejects the whole file with a clear reason", () => {
    const valid = JSON.parse(createBackup(log, NOW)) as Record<string, unknown> & { entries: Record<string, unknown>[] };
    const cases: [string, string, RegExp][] = [
      ["not json", "{oops", /isn't JSON/],
      ["another app's file", JSON.stringify({ ...valid, kind: "something-else" }), /isn't a VolunLocate/],
      ["newer version", JSON.stringify({ ...valid, version: 2 }), /different version/],
      ["no entries", JSON.stringify({ ...valid, entries: "x" }), /no list of entries/],
      ["bad hours", JSON.stringify({ ...valid, entries: [valid.entries[0], { ...valid.entries[1], hours: 30 }] }), /Entry 2 .* invalid hours/],
      ["bad date", JSON.stringify({ ...valid, entries: [{ ...valid.entries[0], date: "2026-02-31" }] }), /Entry 1 .* invalid date/],
      ["missing org", JSON.stringify({ ...valid, entries: [{ ...valid.entries[0], organization: "" }] }), /invalid organization/],
      ["duplicate ids", JSON.stringify({ ...valid, entries: [valid.entries[0], valid.entries[0]] }), /duplicate/],
      ["bad goal", JSON.stringify({ ...valid, goal: { hours: 0, period: "all" } }), /goal isn't valid/],
      ["too large", " ".repeat(HOUR_LIMITS.maxBackupLength + 1), /too large/],
    ];
    for (const [name, text, message] of cases) {
      const result = parseBackup(text);
      assert.ok(!result.ok, name);
      assert.match(result.error, message, name);
    }
  });

  test("an invalid restore never touches existing data", () => {
    const current: HourLog = { entries: [entry()], goal: { hours: 10, period: "all" } };
    const before = serializeLog(current);
    const plan = planRestore(current, JSON.stringify({ kind: "volunlocate-volunteer-hours", version: 1, entries: [{ id: "x" }] }));
    assert.ok(!plan.ok);
    assert.equal(serializeLog(current), before);
  });

  test("restoring over existing entries or a goal needs confirmation; into an empty log it doesn't", () => {
    const backup = createBackup(log, NOW);
    const over = planRestore({ entries: [entry()], goal: null }, backup);
    assert.ok(over.ok);
    assert.equal(over.needsConfirmation, true);
    assert.deepEqual(over.current, { entries: 1, hasGoal: false });
    assert.equal(over.incoming, 2);
    const goalOnly = planRestore({ entries: [], goal: { hours: 5, period: "all" } }, backup);
    assert.ok(goalOnly.ok && goalOnly.needsConfirmation);
    const empty = planRestore(EMPTY_LOG, backup);
    assert.ok(empty.ok && !empty.needsConfirmation);
  });

  test("an empty backup is valid (it restores to no entries)", () => {
    const parsed = parseBackup(createBackup(EMPTY_LOG, NOW));
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.log, EMPTY_LOG);
  });
});

describe("browser storage", () => {
  function fakeStorage(initial: Record<string, string> = {}, { failWrites = false } = {}) {
    const data = new Map(Object.entries(initial));
    return {
      data,
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (failWrites) throw new Error("QuotaExceededError");
        data.set(k, v);
      },
    };
  }

  test("writes and reads the log under its key", () => {
    const storage = fakeStorage();
    const store = createHourStore(() => storage);
    assert.equal(store.read(), "");
    const value = serializeLog({ entries: [entry()], goal: null });
    assert.equal(store.write(value), true);
    assert.equal(storage.data.get(HOURS_STORAGE_KEY), value);
    assert.equal(store.read(), value);
    assert.equal(store.persisted, true);
  });

  test("a failed write keeps the change in memory and reports it isn't saved", () => {
    const storage = fakeStorage({}, { failWrites: true });
    const store = createHourStore(() => storage);
    const value = serializeLog({ entries: [entry()], goal: null });
    assert.equal(store.write(value), false);
    assert.equal(store.persisted, false);
    assert.equal(store.read(), value, "the page keeps working for this session");
    assert.equal(storage.data.size, 0);
  });

  test("blocked storage (access throws) reads as empty and never throws", () => {
    const store = createHourStore(() => {
      throw new Error("SecurityError");
    });
    assert.equal(store.read(), "");
    assert.equal(store.write("{}"), false);
  });

  test("unreadable data is copied to the recovery key before it's overwritten, and only once", () => {
    const storage = fakeStorage({ [HOURS_STORAGE_KEY]: "{corrupt" });
    const store = createHourStore(() => storage);
    store.write(serializeLog({ entries: [entry()], goal: null }));
    assert.equal(storage.data.get(HOURS_RECOVERY_KEY), "{corrupt");
    storage.data.set(HOURS_STORAGE_KEY, '{"version":1,"entries":["also bad"]}');
    store.write(serializeLog(EMPTY_LOG));
    assert.equal(storage.data.get(HOURS_RECOVERY_KEY), "{corrupt", "the first copy is kept");
  });

  test("valid data is overwritten without a recovery copy", () => {
    const storage = fakeStorage({ [HOURS_STORAGE_KEY]: serializeLog({ entries: [entry()], goal: null }) });
    createHourStore(() => storage).write(serializeLog(EMPTY_LOG));
    assert.equal(storage.data.has(HOURS_RECOVERY_KEY), false);
  });
});
