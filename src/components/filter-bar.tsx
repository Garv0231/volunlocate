"use client";

import { ArrowDownUp, BadgeCheck, CalendarDays, MapPin, UserRound, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Select } from "@/components/select";
import { chip, pill, textLink } from "@/components/ui";
import {
  AGE_OPTIONS,
  RADIUS_OPTIONS,
  TYPE_OPTIONS,
  WHEN_OPTIONS,
  activeFilters,
  isFilterSet,
  parseDateKey,
  toggleCategory,
  type CategoryFacet,
  type RadiusChoice,
  type FilterPatch,
  type Filters,
  type OpportunityType,
  type When,
} from "@/lib/filters";

// The filter controls, shared by the desktop toolbar and the phone filter sheet.
// Every change goes straight to the URL (see Explorer), so the controls, the
// active-filter chips and the results always agree.

/** Date, distance, age, type and sort: pills in the desktop toolbar, labeled fields in the sheet. */
export function FilterSelects({
  filters,
  hasLocation,
  radiusChoices,
  today,
  onChange,
  zipHintId,
  showLabels = false,
  variant = "field",
  className = "",
}: {
  filters: Filters;
  hasLocation: boolean;
  /**
   * Distance choices with counts for the current ZIP code and filters (see
   * radiusChoices), or null before they're known or without a ZIP code.
   */
  radiusChoices: RadiusChoice[] | null;
  /** Today's date ("YYYY-MM-DD"), the earliest date that can be picked; null until known. */
  today: string | null;
  onChange: (patch: FilterPatch) => void;
  /** Id of visible text explaining why distance and sort need a ZIP code, while they do. */
  zipHintId?: string;
  showLabels?: boolean;
  variant?: "field" | "pill";
  className?: string;
}) {
  const isPill = variant === "pill";
  const needsZip = hasLocation ? undefined : "Enter a ZIP code to use this";
  // `title` never shows on touch screens, so the distance controls also point
  // at visible text explaining that they need a ZIP code.
  const zipHint = hasLocation ? undefined : zipHintId;

  const distance = (
    <Select
      label="Distance"
      value={filters.radius === null ? "any" : String(filters.radius)}
      disabled={!hasLocation}
      active={isFilterSet(filters, "radius")}
      title={needsZip}
      describedBy={zipHint}
      showLabel={showLabels}
      variant={variant}
      icon={MapPin}
      onChange={(v) => onChange({ radius: v === "any" ? null : Number(v) })}
      options={
        hasLocation && radiusChoices
          ? // Only distances with something to show, with counts; "Any distance" always.
            radiusChoices.map((c) =>
              c.radius === null
                ? { value: "any", label: `Any distance (${c.count})` }
                : { value: String(c.radius), label: `Within ${c.radius} mi (${c.count})` },
            )
          : [...RADIUS_OPTIONS.map((r) => ({ value: String(r), label: `Within ${r} mi` })), { value: "any", label: "Any distance" }]
      }
    />
  );

  return (
    <div className={className}>
      <DateFilter filters={filters} today={today} onChange={onChange} showLabel={showLabels} pillStyle={isPill} />
      {distance}
      <Select
        label="Your age"
        value={filters.age === null ? "" : String(filters.age)}
        active={isFilterSet(filters, "age")}
        showLabel={showLabels}
        variant={variant}
        icon={UserRound}
        onChange={(v) => onChange({ age: v ? Number(v) : null })}
        options={[
          { value: "", label: "Any age" },
          ...AGE_OPTIONS.map((a) => ({ value: String(a), label: a === 18 ? "I'm 18+" : `I'm ${a}` })),
        ]}
      />
      <Select
        label="Type of opportunity"
        value={filters.type}
        active={isFilterSet(filters, "type")}
        showLabel={showLabels}
        variant={variant}
        // Ongoing roles have no date, so a date filter would only linger unseen.
        onChange={(v) =>
          onChange(v === "ongoing" ? { type: "ongoing", when: "any", date: null } : { type: v as OpportunityType })
        }
        options={TYPE_OPTIONS.map((t) => ({ value: t.id, label: t.label }))}
      />
      <Select
        label="Sort by"
        value={hasLocation ? filters.sort : "soonest"}
        disabled={!hasLocation}
        active={isFilterSet(filters, "sort")}
        title={needsZip}
        describedBy={zipHint}
        showLabel={showLabels}
        variant={variant}
        icon={ArrowDownUp}
        onChange={(v) => onChange({ sort: v === "nearest" ? "nearest" : "soonest" })}
        options={[
          { value: "soonest", label: "Soonest first" },
          { value: "nearest", label: "Nearest first" },
        ]}
      />
    </div>
  );
}

/**
 * The date filter: a menu of ranges plus "Pick a date…", which turns the control
 * into the browser's own date picker for one calendar day, with a button to clear
 * it and return to the menu. Ongoing roles have no date, so it's disabled for them.
 */
function DateFilter({
  filters,
  today,
  onChange,
  showLabel,
  pillStyle,
}: {
  filters: Filters;
  today: string | null;
  onChange: (patch: FilterPatch) => void;
  showLabel: boolean;
  pillStyle: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  // "Pick a date…" shows the empty picker until a date is chosen.
  const [picking, setPicking] = useState(false);
  const ongoing = filters.type === "ongoing";
  const showPicker = !ongoing && (filters.date !== null || picking);

  useEffect(() => {
    if (!picking || filters.date) return;
    input.current?.focus();
    try {
      // Opens the calendar where supported; it follows the menu choice, a user action.
      input.current?.showPicker?.();
    } catch {
      // Not allowed or not supported: the focused field still works.
    }
  }, [picking, filters.date]);

  if (!showPicker) {
    return (
      <Select
        label="Date"
        value={ongoing ? "any" : filters.when}
        disabled={ongoing}
        active={isFilterSet(filters, "when")}
        title={ongoing ? "Ongoing roles aren't tied to a date" : undefined}
        showLabel={showLabel}
        variant={pillStyle ? "pill" : "field"}
        icon={CalendarDays}
        onChange={(v) => (v === "pick" ? setPicking(true) : onChange({ when: v as When, date: null }))}
        options={[...WHEN_OPTIONS.map((w) => ({ value: w.id, label: w.label })), { value: "pick", label: "Pick a date…" }]}
      />
    );
  }
  const highlighted = filters.date !== null;
  return (
    <div className={pillStyle ? "inline-block" : "block"}>
      <label htmlFor={id} className={showLabel ? "label-mono mb-1.5 block text-subtle" : "sr-only"}>
        Date
      </label>
      <span className="flex items-center gap-1.5">
        <input
          ref={input}
          id={id}
          type="date"
          value={filters.date ?? ""}
          min={today ?? undefined}
          onChange={(e) => {
            // Once a date is chosen the URL decides what's shown, so removing it
            // elsewhere (its chip, "Clear all") brings the menu back.
            setPicking(false);
            onChange({ date: parseDateKey(e.target.value), when: "any" });
          }}
          className={
            pillStyle
              ? `${pill(highlighted)} min-w-0 px-4 [color-scheme:dark]`
              : `h-11 w-full min-w-0 rounded-xl border px-3 text-base font-medium [color-scheme:dark] sm:h-10 sm:text-sm ${
                  highlighted ? "border-brand/60 bg-brand-soft text-brand-strong" : "border-line-control bg-surface-muted text-ink"
                }`
          }
        />
        <button
          type="button"
          aria-label="Clear the date and show all dates"
          onClick={() => {
            setPicking(false);
            onChange({ date: null, when: "any" });
          }}
          className={
            pillStyle
              ? "press grid size-9 shrink-0 place-items-center rounded-full border border-line-strong bg-raised text-muted hover:text-ink"
              : "press grid size-11 shrink-0 place-items-center rounded-xl border border-line-control bg-surface-muted text-muted hover:text-ink sm:size-10"
          }
        >
          <X aria-hidden className="size-4" />
        </button>
      </span>
    </div>
  );
}

/**
 * Category toggles with result counts. Categories without any current listings
 * are hidden (unless selected, so they can be removed); `facets` is null until
 * the current time is known.
 */
export function CategoryChips({
  facets,
  hours,
  onChange,
  className = "",
}: {
  facets: CategoryFacet[] | null;
  /** The "Service hours" toggle: whether it's on, and how many listings it would show. */
  hours?: { selected: boolean; count: number } | null;
  onChange: (patch: FilterPatch) => void;
  className?: string;
}) {
  if (!facets) {
    return (
      <div aria-hidden className={className}>
        {[112, 136, 96, 104].map((w) => (
          <div key={w} className="h-9 shrink-0 animate-pulse rounded-full bg-surface-muted" style={{ width: w }} />
        ))}
      </div>
    );
  }
  return (
    <div role="group" aria-label="Categories" className={`relative ${className}`}>
      {hours && (
        <button
          type="button"
          aria-pressed={hours.selected}
          aria-describedby="service-hours-hint"
          title="Listings whose organization says it can document volunteer hours for school"
          onClick={() => onChange((current) => ({ hours: !current.hours }))}
          className={chip(hours.selected)}
        >
          <BadgeCheck aria-hidden className="size-4" />
          <span className={hours.count === 0 && !hours.selected ? "text-muted" : undefined}>Service hours</span>
          <span className={`font-mono text-xs tabular-nums ${hours.selected ? "text-brand-strong/80" : "text-subtle"}`}>
            {hours.count}
            <span className="sr-only"> {hours.count === 1 ? "opportunity" : "opportunities"}</span>
          </span>
        </button>
      )}
      {hours && (
        <span id="service-hours-hint" className="sr-only">
          Shows only listings whose organization says it can document volunteer hours for school.
        </span>
      )}
      {facets
        .filter((f) => f.visible)
        .map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.selected}
            onClick={() => onChange((current) => ({ categories: toggleCategory(current.categories, f.id) }))}
            className={chip(f.selected)}
          >
            {/* The accessible name is the visible text plus "opportunities" ("Environment 26
                opportunities"), so voice control can use exactly what's on screen. A category
                with nothing under the current filters reads as quieter. */}
            <span className={f.count === 0 && !f.selected ? "text-muted" : undefined}>{f.label}</span>
            <span className={`font-mono text-xs tabular-nums ${f.selected ? "text-brand-strong/80" : "text-subtle"}`}>
              {f.count}
              <span className="sr-only"> {f.count === 1 ? "opportunity" : "opportunities"}</span>
            </span>
          </button>
        ))}
    </div>
  );
}

/** The filters in use, each removable, plus "Clear all". Renders nothing when none are set. */
export function ActiveFilters({
  filters,
  onChange,
  onReset,
  className = "",
}: {
  filters: Filters;
  onChange: (patch: FilterPatch) => void;
  onReset: () => void;
  className?: string;
}) {
  const active = activeFilters(filters);
  if (active.length === 0) return null;
  return (
    <div role="group" aria-label="Active filters" className={`flex flex-wrap items-center gap-2 ${className}`}>
      {active.map((a) => (
        <button
          key={a.key}
          type="button"
          onClick={() => onChange(a.remove)}
          aria-label={`Remove filter: ${a.label}`}
          className="press inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft pr-2 pl-3 text-sm font-medium text-brand-strong hover:border-brand/70"
        >
          <span className="truncate">{a.label}</span>
          <X aria-hidden className="size-3.5 shrink-0" />
        </button>
      ))}
      <button type="button" onClick={onReset} className={`${textLink} h-8 px-1 text-sm`}>
        Clear all
      </button>
    </div>
  );
}
