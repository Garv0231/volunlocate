"use client";

import { Clock, Pencil, Trash } from "lucide-react";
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
        <h2 id="entries-heading" tabIndex={-1} className="text-lg font-semibold tracking-tight text-ink outline-none">
          Your entries <span className="text-sm font-normal text-muted tabular-nums">({entries.length})</span>
        </h2>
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

      <div className="mt-4 space-y-4">
        {groups.map((group, gi) => (
          <Reveal key={group.key} when="always" index={gi} className="rounded-card border border-line bg-surface shadow-card">
            <h3 className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <span className="label-mono text-subtle">
                {MONTHS[Number(group.key.slice(5, 7)) - 1]} {group.key.slice(0, 4)}
              </span>
              <span className="text-sm text-muted tabular-nums">
                <span className="font-semibold text-ink">{formatHours(monthTotal(group.key))}</span> hours
              </span>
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
    <li className={`px-4 py-4 sm:px-5 ${editing ? "bg-brand-soft/50 shadow-[inset_2px_0_0_var(--brand)]" : ""}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-subtle">
            <time dateTime={entry.date}>{formatEntryDate(entry.date)}</time>
            {editing && <span className="ml-2 font-semibold text-brand-strong">Editing</span>}
          </p>
          <p className="mt-0.5 font-medium break-words text-ink">{entry.organization}</p>
          <p className="text-sm break-words text-muted">{entry.activity}</p>
          {entry.notes && (
            <p className="mt-1.5 text-sm break-words whitespace-pre-line text-muted/90">{entry.notes}</p>
          )}
        </div>
        <p className="shrink-0 rounded-lg border border-line-strong bg-surface-muted px-2.5 py-1 font-mono text-sm font-medium text-ink tabular-nums">
          {formatHours(entry.hours)} h
        </p>
      </div>

      {confirming ? (
        <div role="group" aria-label={`Delete ${label}?`} className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-muted p-3 text-sm">
          <span className="mr-auto text-ink">Delete this entry? This can&apos;t be undone.</span>
          <button type="button" onClick={onDelete} className={`${button.danger} ${size.sm}`}>
            Delete
          </button>
          <button ref={cancelRef} type="button" onClick={onCancelDelete} className={`${button.secondary} ${size.sm}`}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="-my-1 mt-1 flex gap-2 text-sm">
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
