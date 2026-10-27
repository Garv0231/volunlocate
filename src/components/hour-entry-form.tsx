"use client";

import { AlertTriangle, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { INPUT } from "@/components/hour-summary";
import {
  type EntryErrors,
  type EntryFields,
  type EntryInput,
  findDuplicate,
  formatEntryDate,
  formatHours,
  HOUR_LIMITS,
  type HourEntry,
  validateEntryInput,
} from "@/lib/hours";

/** Adds a new entry, or edits `editing`. Validation and duplicate checks happen here. */
export function HourEntryForm({
  editing,
  entries,
  today,
  organizations,
  onSave,
  onCancel,
  autoFocus = false,
}: {
  editing: HourEntry | null;
  entries: HourEntry[];
  today: string;
  /** Suggestions for the organization field. */
  organizations: string[];
  onSave: (fields: EntryFields) => boolean;
  onCancel: () => void;
  /** Focus the first field on mount, e.g. right after saving, for the next entry. */
  autoFocus?: boolean;
}) {
  const id = useId();
  const firstField = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<EntryInput>(() =>
    editing
      ? {
          date: editing.date,
          organization: editing.organization,
          activity: editing.activity,
          hours: String(editing.hours),
          notes: editing.notes,
        }
      : { date: today, organization: "", activity: "", hours: "", notes: "" },
  );
  const [errors, setErrors] = useState<EntryErrors>({});
  const [duplicate, setDuplicate] = useState<{ existing: HourEntry; fields: EntryFields } | null>(null);

  // Move focus to the form when an entry is opened for editing.
  useEffect(() => {
    if (editing || autoFocus) firstField.current?.focus();
  }, [editing, autoFocus]);

  function set<K extends keyof EntryInput>(key: K, value: EntryInput[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setDuplicate(null);
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const result = validateEntryInput(values, today);
    if (!result.ok) {
      setErrors(result.errors);
      const first = (["organization", "activity", "date", "hours", "notes"] as const).find((k) => result.errors[k]);
      if (first) document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    setErrors({});
    const existing = findDuplicate(entries, result.value, editing?.id);
    if (existing) {
      setDuplicate({ existing, fields: result.value });
      return;
    }
    onSave(result.value);
  }

  const field = (key: keyof EntryInput) => ({
    id: `${id}-${key}`,
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": [errors[key] ? `${id}-${key}-error` : null, key === "hours" ? `${id}-hours-hint` : null]
      .filter(Boolean)
      .join(" ") || undefined,
  });

  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <h2 id={`${id}-title`} className="text-lg font-semibold text-ink">
        {editing ? "Edit entry" : "Log volunteer hours"}
      </h2>

      <div className="mt-4 space-y-4">
        <div>
          <Label htmlFor={`${id}-organization`}>Organization</Label>
          <input
            ref={firstField}
            {...field("organization")}
            list={`${id}-organizations`}
            autoComplete="off"
            maxLength={HOUR_LIMITS.organization}
            value={values.organization}
            onChange={(e) => set("organization", e.target.value)}
            placeholder="e.g. North Fulton Community Charities"
            className={INPUT}
          />
          <datalist id={`${id}-organizations`}>
            {organizations.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
          <FieldError id={`${id}-organization-error`} message={errors.organization} />
        </div>

        <div>
          <Label htmlFor={`${id}-activity`}>What you did</Label>
          <input
            {...field("activity")}
            autoComplete="off"
            maxLength={HOUR_LIMITS.activity}
            value={values.activity}
            onChange={(e) => set("activity", e.target.value)}
            placeholder="e.g. Sorted pantry donations"
            className={INPUT}
          />
          <FieldError id={`${id}-activity-error`} message={errors.activity} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor={`${id}-date`}>Date</Label>
            <input
              {...field("date")}
              type="date"
              min={HOUR_LIMITS.minDate}
              max={today}
              value={values.date}
              onChange={(e) => set("date", e.target.value)}
              className={INPUT}
            />
            <FieldError id={`${id}-date-error`} message={errors.date} />
          </div>
          <div>
            <Label htmlFor={`${id}-hours`}>Hours</Label>
            <input
              {...field("hours")}
              inputMode="decimal"
              autoComplete="off"
              value={values.hours}
              onChange={(e) => set("hours", e.target.value)}
              placeholder="2.5"
              className={INPUT}
            />
            <p id={`${id}-hours-hint`} className="mt-1 text-xs text-muted">
              Quarter hours, up to 24
            </p>
            <FieldError id={`${id}-hours-error`} message={errors.hours} />
          </div>
        </div>

        <div>
          <Label htmlFor={`${id}-notes`}>
            Notes <span className="font-normal text-muted">(optional)</span>
          </Label>
          <textarea
            {...field("notes")}
            rows={3}
            maxLength={HOUR_LIMITS.notes}
            value={values.notes}
            onChange={(e) => set("notes", e.target.value)}
            placeholder="e.g. Supervisor's name, or where the confirmation email is"
            className={`${INPUT} h-auto resize-y py-2`}
          />
          <FieldError id={`${id}-notes-error`} message={errors.notes} />
        </div>
      </div>

      {duplicate && (
        <div role="alert" className="mt-4 rounded-xl bg-warn-soft p-3 text-sm text-warn">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            You already logged {formatHours(duplicate.existing.hours)} hours with {duplicate.existing.organization} on{" "}
            {formatEntryDate(duplicate.existing.date)}. Save this one too?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onSave(duplicate.fields)}
              className="rounded-full bg-warn px-3 py-1.5 font-medium text-bg hover:opacity-90"
            >
              Save anyway
            </button>
            <button
              type="button"
              onClick={() => setDuplicate(null)}
              className="rounded-full border border-current/30 px-3 py-1.5 font-medium hover:bg-surface"
            >
              Don&apos;t save
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="submit"
          className="press flex items-center gap-1.5 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-strong"
        >
          {!editing && <Plus aria-hidden className="size-4" />}
          {editing ? "Save changes" : "Add entry"}
        </button>
        {editing && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
      {children}
    </label>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-sm text-warn">
      {message}
    </p>
  );
}
