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

/**
 * The summary card: the goal as a progress ring (or, without a goal, the total
 * logged and a way to set one), then month, year and all-time totals.
 */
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
    <section aria-labelledby="totals-heading" className="panel rounded-[1.5rem] p-5 shadow-float sm:p-6">
      <h2 id="totals-heading" className="sr-only">
        Your totals
      </h2>
      <GoalCard goal={goal} totals={totals} onSave={onSaveGoal} />
      <dl className="mt-6 grid grid-cols-3 border-t border-line pt-5 text-center">
        <Stat label={month} hours={totals.month} />
        <Stat label={year} hours={totals.year} />
        <Stat label="All time" hours={totals.all} />
      </dl>
    </section>
  );
}

function Stat({ label, hours }: { label: string; hours: number }) {
  return (
    <div className="flex min-w-0 flex-col-reverse px-1">
      <dt className="mt-1.5 truncate text-xs text-subtle">{label}</dt>
      <dd className="font-mono text-xl font-medium break-all text-ink tabular-nums sm:text-2xl">
        {formatHours(hours)}
        <span className="sr-only"> {hours === 1 ? "hour" : "hours"}</span>
      </dd>
    </div>
  );
}

/** The progress ring: a full circle is the goal. */
function Ring({ percent, reached, children }: { percent: number; reached: boolean; children: React.ReactNode }) {
  const circumference = 2 * Math.PI * 52;
  return (
    <div className="relative mx-auto size-52">
      <svg viewBox="0 0 120 120" aria-hidden className="size-full -rotate-90">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--surface-hover)" strokeWidth="9" />
        {percent > 0 && (
          <circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke={reached ? "var(--success)" : "var(--brand)"}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${(Math.min(percent, 100) / 100) * circumference} ${circumference}`}
            className="transition-[stroke-dasharray] duration-700 ease-(--ease-out-strong) motion-reduce:transition-none"
          />
        )}
      </svg>
      <div className="absolute inset-0 grid place-content-center px-6 text-center">{children}</div>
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
    <div>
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
            className="mt-4"
          >
            <Ring percent={progress.percent} reached={progress.reached}>
              <span className="font-display text-[3.25rem] leading-none tabular-nums">{formatHours(progress.logged)}</span>
              <span className="mt-2 text-sm text-muted">of {formatHours(progress.goal.hours)} hours</span>
            </Ring>
          </div>
          <p className="mt-4 text-center text-sm text-muted">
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
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-raised p-3 text-sm shadow-[inset_0_0_0_1px_var(--line)]">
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
          <div className="mt-4">
            <Ring percent={0} reached={false}>
              <span className="font-display text-[3.25rem] leading-none tabular-nums">{formatHours(totals.all)}</span>
              <span className="mt-2 text-sm text-muted">{totals.all === 1 ? "hour" : "hours"} logged</span>
            </Ring>
          </div>
          <p className="mt-4 text-center text-sm text-muted">
            Set a target, like your school&apos;s or club&apos;s service-hour requirement, to see your progress.
          </p>
          <div className="mt-4 flex justify-center">
            <button type="button" onClick={() => setEditing(true)} className={`${button.secondary} ${size.sm}`}>
              <Target aria-hidden className="size-4" />
              Set a goal
            </button>
          </div>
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
    <form onSubmit={submit} noValidate>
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
