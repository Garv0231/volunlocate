"use client";

import { Target } from "lucide-react";
import { useId, useState } from "react";
import {
  formatHours,
  type GoalPeriod,
  goalProgress,
  type HourGoal,
  type HourTotals,
  validateGoalInput,
} from "@/lib/hours";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Month, year and all-time totals, plus the personal goal. */
export function HourSummary({
  totals,
  today,
  goal,
  onSaveGoal,
}: {
  totals: HourTotals;
  today: string;
  goal: HourGoal | null;
  onSaveGoal: (goal: HourGoal | null) => void;
}) {
  const month = MONTHS[Number(today.slice(5, 7)) - 1];
  const year = today.slice(0, 4);
  return (
    <section aria-labelledby="totals-heading" className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <h2 id="totals-heading" className="sr-only">
        Your totals
      </h2>
      <dl className="grid grid-cols-3 gap-3">
        <Stat label={`${month}`} hours={totals.month} />
        <Stat label={year} hours={totals.year} />
        <Stat label="All time" hours={totals.all} />
      </dl>
      <GoalCard goal={goal} totals={totals} onSave={onSaveGoal} />
    </section>
  );
}

function Stat({ label, hours }: { label: string; hours: number }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-3 shadow-card sm:p-5">
      <dt className="truncate text-xs font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-2 flex flex-wrap items-baseline gap-x-1">
        <span className="text-xl font-semibold tracking-tight break-all text-ink tabular-nums sm:text-3xl">
          {formatHours(hours)}
        </span>
        <span className="text-sm text-muted">{hours === 1 ? "hour" : "hours"}</span>
      </dd>
    </div>
  );
}

function GoalCard({
  goal,
  totals,
  onSave,
}: {
  goal: HourGoal | null;
  totals: HourTotals;
  onSave: (goal: HourGoal | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const progress = goalProgress(goal, totals);

  if (editing) {
    return (
      <GoalForm
        goal={goal}
        onCancel={() => setEditing(false)}
        onSave={(next) => {
          onSave(next);
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Target aria-hidden className="size-4 text-brand" />
          {progress ? `Goal: ${formatHours(progress.goal.hours)} hours ${progress.goal.period === "year" ? "this year" : "in total"}` : "Your goal"}
        </h3>
        {progress && !confirmRemove && (
          <div className="flex shrink-0 gap-3 text-sm">
            <button type="button" onClick={() => setEditing(true)} className="font-medium text-brand hover:underline">
              Edit
            </button>
            <button type="button" onClick={() => setConfirmRemove(true)} className="font-medium text-muted hover:text-ink">
              Remove
            </button>
          </div>
        )}
      </div>
      {progress ? (
        <>
          <div
            role="progressbar"
            aria-label="Progress toward your goal"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress.percent}
            aria-valuetext={`${formatHours(progress.logged)} of ${formatHours(progress.goal.hours)} hours`}
            className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-muted"
          >
            <div className="h-full rounded-full bg-brand transition-[width] motion-reduce:transition-none" style={{ width: `${progress.percent}%` }} />
          </div>
          <p className="mt-3 text-sm text-muted">
            <span className="font-medium text-ink tabular-nums">
              {formatHours(progress.logged)} of {formatHours(progress.goal.hours)} hours
            </span>{" "}
            ({progress.percent}%){" · "}
            {progress.reached ? "Goal reached. Nice work!" : `${formatHours(progress.remaining)} to go`}
          </p>
          {confirmRemove && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-surface-muted p-3 text-sm">
              <span className="mr-auto text-ink">Remove your goal? Your entries stay.</span>
              <button
                type="button"
                onClick={() => {
                  onSave(null);
                  setConfirmRemove(false);
                }}
                className="rounded-full bg-warn px-3 py-1.5 font-medium text-bg hover:opacity-90"
              >
                Remove goal
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                className="rounded-full border border-line px-3 py-1.5 font-medium text-ink hover:bg-surface"
              >
                Keep it
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            Set a target, like your school&apos;s or club&apos;s service-hour requirement, to see your progress.
          </p>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-4 rounded-full border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            Set a goal
          </button>
        </>
      )}
    </div>
  );
}

function GoalForm({
  goal,
  onSave,
  onCancel,
}: {
  goal: HourGoal | null;
  onSave: (goal: HourGoal) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [hours, setHours] = useState(goal ? String(goal.hours) : "");
  const [period, setPeriod] = useState<GoalPeriod>(goal?.period ?? "all");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const result = validateGoalInput(hours, period);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSave(result.value);
  }

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Target aria-hidden className="size-4 text-brand" />
        {goal ? "Edit your goal" : "Set a goal"}
      </h3>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <div>
          <label htmlFor={`${id}-hours`} className="text-xs font-medium text-muted">
            Hours
          </label>
          <input
            id={`${id}-hours`}
            inputMode="decimal"
            autoComplete="off"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            placeholder="40"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor={`${id}-period`} className="text-xs font-medium text-muted">
            Counts
          </label>
          <select
            id={`${id}-period`}
            value={period}
            onChange={(e) => setPeriod(e.target.value as GoalPeriod)}
            className={INPUT}
          >
            <option value="all">All hours</option>
            <option value="year">This year&apos;s hours</option>
          </select>
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-2 text-sm text-warn">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button type="submit" className="press rounded-full bg-brand px-4 py-2 text-sm font-semibold text-on-brand hover:bg-brand-strong">
          Save goal
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted">
          Cancel
        </button>
      </div>
    </form>
  );
}

export const INPUT =
  "mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3 text-base text-ink outline-none placeholder:text-muted focus:border-brand/60 aria-[invalid=true]:border-warn sm:text-sm";
