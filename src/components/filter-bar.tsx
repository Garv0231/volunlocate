"use client";

import { KeywordSearch } from "@/components/keyword-search";
import { Select } from "@/components/select";
import { ZIP_HINT_ID } from "@/components/zip-search";
import { CATEGORIES } from "@/lib/categories";
import {
  AGE_OPTIONS,
  RADIUS_OPTIONS,
  TYPE_OPTIONS,
  WHEN_OPTIONS,
  activeFilterCount,
  isFilterSet,
  toggleCategory,
  type FilterPatch,
  type Filters,
  type OpportunityType,
  type When,
} from "@/lib/filters";

export function FilterBar({
  filters,
  hasLocation,
  onChange,
  onReset,
}: {
  filters: Filters;
  hasLocation: boolean;
  onChange: (patch: FilterPatch) => void;
  onReset: () => void;
}) {
  const needsZip = hasLocation ? undefined : "Enter a ZIP code to use this";
  // `title` never shows on touch screens, so the distance controls also point
  // at the visible hint under the ZIP field, which shows while no ZIP is set.
  const zipHint = !hasLocation && !filters.zip ? ZIP_HINT_ID : undefined;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <KeywordSearch query={filters.query} onCommit={(query) => onChange({ query })} />
        <Select
          label="Distance"
          value={filters.radius === null ? "any" : String(filters.radius)}
          disabled={!hasLocation}
          active={isFilterSet(filters, "radius")}
          title={needsZip}
          describedBy={zipHint}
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
          onChange={(v) => onChange({ when: v as When })}
          options={WHEN_OPTIONS.map((w) => ({ value: w.id, label: w.label }))}
        />
        <Select
          label="Your age"
          value={filters.age === null ? "" : String(filters.age)}
          active={isFilterSet(filters, "age")}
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
          className="col-span-2 sm:col-span-1"
          onChange={(v) => onChange({ sort: v === "nearest" ? "nearest" : "soonest" })}
          options={[
            { value: "soonest", label: "Soonest first" },
            { value: "nearest", label: "Nearest first" },
          ]}
        />
        {activeFilterCount(filters) > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="col-span-2 h-10 rounded-full px-3 text-sm font-medium text-brand hover:underline sm:col-span-1"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {CATEGORIES.map((c) => {
          const active = filters.categories.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange((current) => ({ categories: toggleCategory(current.categories, c.id) }))}
              className={`h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${
                active
                  ? "border-brand bg-brand text-on-brand"
                  : "border-line bg-surface text-ink hover:border-muted/40"
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
