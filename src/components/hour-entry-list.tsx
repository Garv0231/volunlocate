"use client";

import { Clock, Pencil, Trash } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
}: {
  entries: HourEntry[];
  editingId: string | null;
  onEdit: (entry: HourEntry) => void;
  onDelete: (entry: HourEntry) => void;
}) {
  const [order, setOrder] = useState<SortOrder>("newest");
  const [shown, setShown] = useState(PAGE);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
        <Clock aria-hidden className="size-8 text-muted" />
        <p className="mt-3 font-medium text-ink">No hours logged yet</p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          Add your first entry with the form. Your entries, totals and goal will show up here.
        </p>
      </div>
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
        <h2 id="entries-heading" tabIndex={-1} className="text-lg font-semibold text-ink outline-none">
          Your entries <span className="text-sm font-normal text-muted">({entries.length})</span>
        </h2>
        <label className="flex items-center gap-2 text-sm text-muted">
          Sort
          <select
            value={order}
            onChange={(e) => setOrder(e.target.value as SortOrder)}
            className="h-9 rounded-full border border-line bg-surface px-3 text-sm font-medium text-ink"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>

      <div className="mt-4 space-y-6">
        {groups.map((group) => (
          <div key={group.key}>
            <h3 className="flex items-baseline justify-between border-b border-line pb-2 text-sm font-semibold text-ink">
              {MONTHS[Number(group.key.slice(5, 7)) - 1]} {group.key.slice(0, 4)}
              <span className="font-normal text-muted tabular-nums">{formatHours(monthTotal(group.key))} hours</span>
            </h3>
            <ul className="divide-y divide-line">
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
          </div>
        ))}
      </div>

      {sorted.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="mt-6 w-full rounded-full border border-line px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-muted"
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
    <li className={`py-4 ${editing ? "-mx-3 rounded-xl bg-brand-soft/60 px-3" : ""}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">
            <time dateTime={entry.date}>{formatEntryDate(entry.date)}</time>
            {editing && <span className="ml-2 font-semibold text-brand-strong">Editing</span>}
          </p>
          <p className="mt-0.5 font-medium break-words text-ink">{entry.organization}</p>
          <p className="text-sm break-words text-muted">{entry.activity}</p>
          {entry.notes && (
            <p className="mt-1.5 text-sm break-words whitespace-pre-line text-muted/90">{entry.notes}</p>
          )}
        </div>
        <p className="shrink-0 rounded-full bg-brand-soft px-2.5 py-1 text-sm font-semibold text-brand-strong tabular-nums">
          {formatHours(entry.hours)} h
        </p>
      </div>

      {confirming ? (
        <div role="group" aria-label={`Delete ${label}?`} className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-surface-muted p-3 text-sm">
          <span className="mr-auto text-ink">Delete this entry? This can&apos;t be undone.</span>
          <button type="button" onClick={onDelete} className="rounded-full bg-warn px-3 py-1.5 font-medium text-bg hover:opacity-90">
            Delete
          </button>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancelDelete}
            className="rounded-full border border-line px-3 py-1.5 font-medium text-ink hover:bg-surface"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="mt-2 flex gap-4 text-sm">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit entry: ${label}`}
            className="flex items-center gap-1.5 font-medium text-brand hover:underline"
          >
            <Pencil aria-hidden className="size-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={onAskDelete}
            aria-label={`Delete entry: ${label}`}
            className="flex items-center gap-1.5 font-medium text-muted hover:text-warn"
          >
            <Trash aria-hidden className="size-3.5" />
            Delete
          </button>
        </div>
      )}
    </li>
  );
}
