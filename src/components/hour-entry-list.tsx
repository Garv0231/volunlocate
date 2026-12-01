"use client";

import { Clock, Pencil, Plus, Trash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Reveal } from "@/components/reveal";
import { Select } from "@/components/select";
import { button, size, textLink } from "@/components/ui";
import { formatEntryDate, formatHours, type HourEntry, type SortOrder, sortEntries } from "@/lib/hours";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const PAGE = 50;

/** Entries grouped by month, newest first by default, with inline delete confirmation. */
export function HourEntryList({
  entries,
  editingId,
  onEdit,
  onDelete,
  onLogNew,
}: {
  entries: HourEntry[];
  editingId: string | null;
  onEdit: (entry: HourEntry) => void;
  onDelete: (entry: HourEntry) => void;
  /** "Log hours": takes you to the entry form. */
  onLogNew?: () => void;
}) {
  const [order, setOrder] = useState<SortOrder>("newest");
  const [shown, setShown] = useState(PAGE);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (entries.length === 0) {
    return (
      <EmptyState icon={<Clock aria-hidden />} title="No hours logged yet">
        Log your first entry with the form. Your entries and month-by-month totals will show up here.
      </EmptyState>
    );
  }

  const sorted = sortEntries(entries, order);
  const visible = sorted.slice(0, shown);
  const groups: { key: string; entries: HourEntry[] }[] = [];
  for (const entry of visible) {
    const key = entry.date.slice(0, 7);
    if (groups.at(-1)?.key !== key) groups.push({ key, entries: [] });
    groups.at(-1)!.entries.push(entry);
  }
  // Month subtotals use every entry, not just the ones shown.
  const monthTotal = (key: string) =>
    entries.filter((e) => e.date.startsWith(key)).reduce((sum, e) => sum + Math.round(e.hours * 4), 0) / 4;

  return (
    <section aria-labelledby="entries-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="entries-heading" tabIndex={-1} className="font-display text-[1.75rem] leading-tight text-ink outline-none sm:text-[2rem]">
          Your entries{" "}
          <span className="font-sans text-base font-normal tracking-normal text-muted tabular-nums">({entries.length})</span>
        </h2>
        <div className="flex items-center gap-2">
          {onLogNew && (
            <button type="button" onClick={onLogNew} className={`${button.primary} ${size.sm} lg:hidden`}>
              <Plus aria-hidden className="size-4" />
              Log hours
            </button>
          )}
          <Select
          label="Sort"
          value={order}
          onChange={(value) => setOrder(value as SortOrder)}
          options={[
            { value: "newest", label: "Newest first" },
            { value: "oldest", label: "Oldest first" },
          ]}
          className="w-40"
          />
        </div>
      </div>

      <div className="mt-2 space-y-2">
        {groups.map((group, gi) => (
          <Reveal key={group.key} when="always" index={gi}>
            <h3 className="mt-6 flex items-baseline justify-between gap-3 border-b border-line pb-2.5">
              <span className="label-mono text-subtle">
                {MONTHS[Number(group.key.slice(5, 7)) - 1]} {group.key.slice(0, 4)}
              </span>
              <span className="text-sm text-muted tabular-nums">
                <span className="font-semibold text-ink">{formatHours(monthTotal(group.key))}</span> hours
              </span>
            </h3>
            <ul className="divide-y divide-line border-b border-line">
              {group.entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  editing={entry.id === editingId}
                  confirming={entry.id === confirmingId}
                  onEdit={() => {
                    setConfirmingId(null);
                    onEdit(entry);
                  }}
                  onAskDelete={() => setConfirmingId(entry.id)}
                  onCancelDelete={() => setConfirmingId(null)}
                  onDelete={() => {
                    setConfirmingId(null);
                    onDelete(entry);
                  }}
                />
              ))}
            </ul>
          </Reveal>
        ))}
      </div>

      {sorted.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className={`${button.secondary} ${size.md} mt-4 w-full`}
        >
          Show more ({sorted.length - shown} more)
        </button>
      )}
    </section>
  );
}

function EntryRow({
  entry,
  editing,
  confirming,
  onEdit,
  onAskDelete,
  onCancelDelete,
  onDelete,
}: {
  entry: HourEntry;
  editing: boolean;
  confirming: boolean;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onDelete: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Put focus on the safe choice when asking to confirm a delete.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);
  const label = `${entry.organization}, ${formatEntryDate(entry.date)}`;

  return (
    <li className={`py-4 ${editing ? "-mx-3 rounded-xl bg-brand-soft/50 px-3 shadow-[inset_0_0_0_1px_rgb(61_139_255/0.45)]" : ""}`}>
      <div className="flex items-start gap-4">
        {/* The day as a diary does it: a big number over the weekday. */}
        <p aria-hidden className="w-11 shrink-0 text-center">
          <span className="font-display block text-[1.625rem] leading-none tabular-nums">{Number(entry.date.slice(8, 10))}</span>
          <span className="mt-1 block font-mono text-[11px] text-subtle uppercase">{weekdayShort(entry.date)}</span>
        </p>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-subtle">
            <time dateTime={entry.date} className="sr-only sm:not-sr-only">
              {formatEntryDate(entry.date)}
            </time>
            {editing && <span className="ml-2 font-semibold text-brand-strong">Editing</span>}
          </p>
          <p className="font-medium break-words text-ink">{entry.organization}</p>
          <p className="text-sm break-words text-muted">{entry.activity}</p>
          {entry.notes && (
            <p className="mt-1.5 text-sm break-words whitespace-pre-line text-muted/90">{entry.notes}</p>
          )}
        </div>
        <p className="shrink-0 pt-0.5 font-mono text-lg font-medium text-ink tabular-nums">
          {formatHours(entry.hours)}
          <span className="ml-1 text-sm text-subtle">h</span>
        </p>
      </div>

      {confirming ? (
        <div role="group" aria-label={`Delete ${label}?`} className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-raised p-3 text-sm shadow-[inset_0_0_0_1px_var(--line)] sm:ml-15">
          <span className="mr-auto text-ink">Delete this entry? This can&apos;t be undone.</span>
          <button type="button" onClick={onDelete} className={`${button.danger} ${size.sm}`}>
            Delete
          </button>
          <button ref={cancelRef} type="button" onClick={onCancelDelete} className={`${button.secondary} ${size.sm}`}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="-my-1 mt-1 flex gap-2 text-sm sm:ml-15">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit entry: ${label}`}
            className={`${textLink} flex items-center gap-1.5 py-2 pr-2`}
          >
            <Pencil aria-hidden className="size-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={onAskDelete}
            aria-label={`Delete entry: ${label}`}
            className="flex items-center gap-1.5 px-2 py-2 font-medium text-muted transition-colors hover:text-danger"
          >
            <Trash aria-hidden className="size-3.5" />
            Delete
          </button>
        </div>
      )}
    </li>
  );
}

/** "Sat" for "2026-11-21" (a calendar date, so no time zone is involved). */
function weekdayShort(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}
