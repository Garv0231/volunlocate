"use client";

import { X } from "lucide-react";
import { Select } from "@/components/select";
import { chip, textLink } from "@/components/ui";
import {
  AGE_OPTIONS,
  RADIUS_OPTIONS,
  TYPE_OPTIONS,
  WHEN_OPTIONS,
  activeFilters,
  isFilterSet,
  toggleCategory,
  type CategoryFacet,
  type FilterPatch,
  type Filters,
  type OpportunityType,
  type When,
} from "@/lib/filters";

// The filter controls, shared by the desktop toolbar and the phone filter sheet.
// Every change goes straight to the URL (see Explorer), so the controls, the
// active-filter chips and the results always agree.

/** Distance, type, date, age and sort. */
export function FilterSelects({
  filters,
  hasLocation,
  onChange,
  zipHintId,
  showLabels = false,
  className = "",
}: {
  filters: Filters;
  hasLocation: boolean;
  onChange: (patch: FilterPatch) => void;
  /** Id of visible text explaining why distance and sort need a ZIP code, while they do. */
  zipHintId?: string;
  showLabels?: boolean;
  className?: string;
}) {
  const needsZip = hasLocation ? undefined : "Enter a ZIP code to use this";
  // `title` never shows on touch screens, so the distance controls also point
  // at visible text explaining that they need a ZIP code.
  const zipHint = hasLocation ? undefined : zipHintId;

  return (
    <div className={className}>
      <Select
        label="Distance"
        value={filters.radius === null ? "any" : String(filters.radius)}
        disabled={!hasLocation}
        active={isFilterSet(filters, "radius")}
        title={needsZip}
        describedBy={zipHint}
        showLabel={showLabels}
        onChange={(v) => onChange({ radius: v === "any" ? null : Number(v) })}
        options={[
          ...RADIUS_OPTIONS.map((r) => ({ value: String(r), label: `Within ${r} mi` })),
          { value: "any", label: "Any distance" },
        ]}
      />
      <Select
        label="Type of opportunity"
        value={filters.type}
        active={isFilterSet(filters, "type")}
        showLabel={showLabels}
        // Ongoing roles have no date, so a date filter would only linger unseen.
        onChange={(v) =>
          onChange(v === "ongoing" ? { type: "ongoing", when: "any" } : { type: v as OpportunityType })
        }
        options={TYPE_OPTIONS.map((t) => ({ value: t.id, label: t.label }))}
      />
      <Select
        label="Date"
        value={filters.type === "ongoing" ? "any" : filters.when}
        disabled={filters.type === "ongoing"}
        active={isFilterSet(filters, "when")}
        title={filters.type === "ongoing" ? "Ongoing roles aren't tied to a date" : undefined}
        showLabel={showLabels}
        onChange={(v) => onChange({ when: v as When })}
        options={WHEN_OPTIONS.map((w) => ({ value: w.id, label: w.label }))}
      />
      <Select
        label="Your age"
        value={filters.age === null ? "" : String(filters.age)}
        active={isFilterSet(filters, "age")}
        showLabel={showLabels}
        onChange={(v) => onChange({ age: v ? Number(v) : null })}
        options={[
          { value: "", label: "Any age" },
          ...AGE_OPTIONS.map((a) => ({ value: String(a), label: a === 18 ? "I'm 18+" : `I'm ${a}` })),
        ]}
      />
      <Select
        label="Sort by"
        value={hasLocation ? filters.sort : "soonest"}
        disabled={!hasLocation}
        active={isFilterSet(filters, "sort")}
        title={needsZip}
        describedBy={zipHint}
        showLabel={showLabels}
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
 * Category toggles with result counts. Categories without any current listings
 * are hidden (unless selected, so they can be removed); `facets` is null until
 * the current time is known.
 */
export function CategoryChips({
  facets,
  onChange,
  className = "",
}: {
  facets: CategoryFacet[] | null;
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
    <div role="group" aria-label="Categories" className={className}>
      {facets
        .filter((f) => f.visible)
        .map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.selected}
            aria-label={`${f.label}, ${f.count} ${f.count === 1 ? "opportunity" : "opportunities"}`}
            onClick={() => onChange((current) => ({ categories: toggleCategory(current.categories, f.id) }))}
            className={chip(f.selected)}
          >
            {/* A category with nothing under the current filters reads as quieter. */}
            <span className={f.count === 0 && !f.selected ? "text-muted" : undefined}>{f.label}</span>
            <span
              aria-hidden
              className={`font-mono text-xs tabular-nums ${f.selected ? "text-brand-strong/80" : "text-subtle"}`}
            >
              {f.count}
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
