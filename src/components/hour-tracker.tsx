"use client";

import { AlertTriangle, Check } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { HourData, downloadText } from "@/components/hour-data";
import { HourEntryForm } from "@/components/hour-entry-form";
import { HourEntryList } from "@/components/hour-entry-list";
import { HourSummary } from "@/components/hour-summary";
import { Notice } from "@/components/notice";
import { site } from "@/config/site";
import { type UpdateResult, useHourLog } from "@/hooks/use-hour-log";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import { canLogHours, hoursPrefill } from "@/lib/hours-prefill";
import {
  addEntry,
  createEntry,
  type EntryFields,
  type HourEntry,
  type HourGoal,
  type HourLog,
  hourTotals,
  removeEntry,
  sortEntries,
  updateEntry,
} from "@/lib/hours";
import { dateKey } from "@/lib/time";

type Message = { tone: "success" | "error"; text: string } | null;

export function HourTracker() {
  const now = useNow();
  const searchParams = useSearchParams();
  const { log, problem, skipped, ready, raw, persisted, update } = useHourLog();
  const [editingId, setEditingId] = useState<string | null>(null);
  // Changing the key gives a fresh form after each save.
  const [formKey, setFormKey] = useState(0);
  // After a save, focus the fresh form for the next entry (but not after a delete or restore).
  const [focusForm, setFocusForm] = useState(false);
  const [entryMessage, setEntryMessage] = useState<Message>(null);
  const [dataMessage, setDataMessage] = useState<Message>(null);

  const organizations = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    const add = (name: string) => {
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        names.push(name);
      }
    };
    sortEntries(log.entries).forEach((e) => add(e.organization));
    getEvents()
      .map((e) => e.organizer)
      .sort((a, b) => a.localeCompare(b))
      .forEach(add);
    return names;
  }, [log.entries]);

  if (!ready || !now) return <TrackerSkeleton />;

  const today = dateKey(now, site.timeZone);
  const totals = hourTotals(log.entries, today);
  const editing = log.entries.find((e) => e.id === editingId) ?? null;
  // "Log hours" from a saved opportunity: /hours?log=<listing id> fills in the first
  // new-entry form. Unknown IDs, and events that haven't started, are ignored.
  const logFor = getEvents().find((e) => e.id === searchParams.get("log")) ?? null;
  const prefill = logFor && canLogHours(logFor, now) && formKey === 0 && !editing ? hoursPrefill(logFor, now, today) : undefined;

  function report(result: UpdateResult, success: string, set: (m: Message) => void): boolean {
    if (!result.ok) {
      set({ tone: "error", text: result.error });
      return false;
    }
    // If it was only kept in memory, the notice at the top says so.
    set({ tone: "success", text: success });
    return true;
  }

  function saveEntry(fields: EntryFields): boolean {
    const id = editing?.id;
    const result = update((current: HourLog) => {
      if (!id) return addEntry(current, createEntry(fields, new Date()));
      if (!current.entries.some((e) => e.id === id)) {
        throw new Error("This entry was deleted in another tab, so your changes weren't saved.");
      }
      return updateEntry(current, id, fields, new Date());
    });
    const saved = report(result, id ? "Changes saved." : "Entry added.", setEntryMessage);
    if (saved) {
      setEditingId(null);
      setFormKey((k) => k + 1);
      setFocusForm(true);
    }
    return saved;
  }

  function deleteEntry(entry: HourEntry) {
    const result = update((current) => removeEntry(current, entry.id));
    if (report(result, "Entry deleted.", setEntryMessage)) {
      if (editingId === entry.id) {
        setEditingId(null);
        setFormKey((k) => k + 1);
        setFocusForm(false);
      }
      // The row is gone, so put focus somewhere sensible.
      document.getElementById("entries-heading")?.focus();
    }
  }

  function saveGoal(goal: HourGoal | null) {
    const result = update((current) => ({ ...current, goal }));
    report(result, goal ? "Goal saved." : "Goal removed.", setEntryMessage);
  }

  function restore(next: HourLog, summary: string): boolean {
    const ok = report(update(() => next), summary, setDataMessage);
    if (ok) {
      setEditingId(null);
      setFormKey((k) => k + 1);
      setFocusForm(false);
    }
    return ok;
  }

  return (
    <div className="space-y-8">
      {(problem || !persisted) && (
        <div className="space-y-3">
          {problem && (
            <Notice>
              <p>
                {problem === "unreadable"
                  ? "The hours saved in this browser couldn't be read, so they aren't shown."
                  : skipped > 0
                    ? `${skipped} saved ${skipped === 1 ? "entry" : "entries"} couldn't be read and ${skipped === 1 ? "isn't" : "aren't"} shown. Everything else is fine.`
                    : "Your saved goal couldn't be read and isn't shown. Your entries are fine."}{" "}
                Nothing has been deleted: before anything new is saved, the original data is set aside in this
                browser.
              </p>
              {raw && (
                <button
                  type="button"
                  onClick={() =>
                    downloadText(`${site.storageKeyPrefix}-hours-unreadable-${today}.txt`, raw, "text/plain")
                  }
                  className="mt-2 font-medium underline"
                >
                  Download the original data
                </button>
              )}
            </Notice>
          )}
          {!persisted && (
            <Notice role="status">
              <p>
                This browser isn&apos;t letting VolunLocate store data, so your hours are kept only until this tab
                is closed or reloaded. Download a backup below to keep them.
              </p>
            </Notice>
          )}
        </div>
      )}

      {/* Summary and the entry form on the left, the log on the right; one column on phones. */}
      <div className="grid items-start gap-8 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-12">
        <div className="space-y-6">
          <HourSummary totals={totals} today={today} goal={log.goal} onSaveGoal={saveGoal} />
          <div id="log-form" className="space-y-3">
            <HourEntryForm
              key={editing ? `edit-${editing.id}` : `add-${formKey}`}
              editing={editing}
              entries={log.entries}
              today={today}
              organizations={organizations}
              onSave={saveEntry}
              onCancel={() => {
                setEditingId(null);
                setEntryMessage(null);
              }}
              // Arriving from "Log hours", focus the filled-in form so it's on screen.
              autoFocus={focusForm || prefill !== undefined}
              prefill={prefill}
            />
            <Status message={entryMessage} />
          </div>
        </div>
        <HourEntryList
          entries={log.entries}
          editingId={editing?.id ?? null}
          onEdit={(entry) => {
            setEntryMessage(null);
            setEditingId(entry.id);
          }}
          onDelete={deleteEntry}
          onLogNew={() => {
            setEditingId(null);
            setEntryMessage(null);
            // The form's first field; focusing it scrolls it into view.
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>("#log-form input")?.focus());
          }}
        />
      </div>

      <div className="space-y-3">
        <HourData
          log={log}
          today={today}
          onRestore={restore}
          onMessage={(tone, text) => setDataMessage({ tone, text })}
        />
        <Status message={dataMessage} />
      </div>
    </div>
  );
}

/** A live region that's always in the page, so screen readers announce changes. */
function Status({ message }: { message: Message }) {
  return (
    <div role="status" aria-live="polite">
      {message && (
        <p
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
            message.tone === "error"
              ? "border-danger/30 bg-danger-soft text-danger"
              : "border-success/25 bg-success-soft text-success"
          }`}
        >
          {message.tone === "error" ? (
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          ) : (
            <Check aria-hidden className="mt-0.5 size-4 shrink-0" />
          )}
          {message.text}
        </p>
      )}
    </div>
  );
}

export function TrackerSkeleton() {
  return (
    <div aria-hidden className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-12">
        <div className="space-y-6">
          <div className="h-[25rem] animate-pulse rounded-[1.5rem] bg-surface" />
          <div className="h-[30rem] animate-pulse rounded-card bg-surface" />
        </div>
        <div className="h-64 animate-pulse rounded-card bg-surface-muted" />
      </div>
    </div>
  );
}
