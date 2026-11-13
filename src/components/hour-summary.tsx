"use client";

import { Target } from "lucide-react";
import { useId, useState } from "react";
import { button, field, size, textLink } from "@/components/ui";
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
    <div className="min-w-0 rounded-card border border-line bg-surface p-3.5 shadow-card sm:p-5">
      <dt className="label-mono truncate text-subtle">{label}</dt>
      {/* On phones the unit sits under the number, so all three cards line up. */}
      <dd className="mt-2 flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-1">
        <span className="text-2xl font-bold tracking-[-0.02em] break-all text-ink tabular-nums sm:text-4xl">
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
    <div className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Target aria-hidden className={`size-4 shrink-0 ${progress?.reached ? "text-success" : "text-muted"}`} />
          {progress ? `Goal: ${formatHours(progress.goal.hours)} hours ${progress.goal.period === "year" ? "this year" : "in total"}` : "Your goal"}
        </h3>
        {progress && !confirmRemove && (
          <div className="-my-2 flex shrink-0 gap-1 text-sm">
            <button type="button" onClick={() => setEditing(true)} className={`${textLink} px-1.5 py-2`}>
              Edit
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              className="px-1.5 py-2 font-medium text-muted transition-colors hover:text-ink"
            >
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
            <div
              className={`h-full rounded-full transition-[width] duration-500 ease-(--ease-out-strong) motion-reduce:transition-none ${
                progress.reached ? "bg-success" : "bg-brand"
              }`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <p className="mt-3 text-sm text-muted">
            <span className="font-medium text-ink tabular-nums">
              {formatHours(progress.logged)} of {formatHours(progress.goal.hours)} hours
            </span>{" "}
            ({progress.percent}%){" · "}
            {progress.reached ? (
              <span className="font-medium text-success">Goal reached. Nice work!</span>
            ) : (
              `${formatHours(progress.remaining)} to go`
            )}
          </p>
          {confirmRemove && (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface-muted p-3 text-sm">
              <span className="mr-auto text-ink">Remove your goal? Your entries stay.</span>
              <button
                type="button"
                onClick={() => {
                  onSave(null);
                  setConfirmRemove(false);
                }}
                className={`${button.danger} ${size.sm}`}
              >
                Remove goal
              </button>
              <button type="button" onClick={() => setConfirmRemove(false)} className={`${button.secondary} ${size.sm}`}>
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
          <button type="button" onClick={() => setEditing(true)} className={`${button.secondary} ${size.sm} mt-4`}>
            <Target aria-hidden className="size-4" />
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
    <form onSubmit={submit} noValidate className="rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Target aria-hidden className="size-4 text-muted" />
        {goal ? "Edit your goal" : "Set a goal"}
      </h3>
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
        <div>
          <label htmlFor={`${id}-hours`} className="text-sm font-medium text-ink">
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
          <label htmlFor={`${id}-period`} className="text-sm font-medium text-ink">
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
        <p id={`${id}-error`} className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button type="submit" className={`${button.primary} ${size.sm}`}>
          Save goal
        </button>
        <button type="button" onClick={onCancel} className={`${button.secondary} ${size.sm}`}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Hour-tracker text fields: the shared field style at full height. */
export const INPUT = `${field} mt-1.5 h-11 px-3`;
