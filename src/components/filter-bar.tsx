"use client";

import { Search } from "lucide-react";
import { Select } from "@/components/select";
import { CATEGORIES, type CategoryId } from "@/lib/categories";
import {
  AGE_OPTIONS,
  RADIUS_OPTIONS,
  WHEN_OPTIONS,
  activeFilterCount,
  type Filters,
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
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
}) {
  const needsZip = hasLocation ? undefined : "Enter a ZIP code to use this";

  function toggleCategory(id: CategoryId) {
    onChange({
      categories: filters.categories.includes(id)
        ? filters.categories.filter((c) => c !== id)
        : [...filters.categories, id],
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <div className="relative col-span-2 sm:w-64">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <label htmlFor="keyword" className="sr-only">
            Search by keyword
          </label>
          <input
            id="keyword"
            type="search"
            placeholder="Search by keyword"
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
            className="h-10 w-full rounded-full border border-line bg-surface pr-4 pl-10 text-sm text-ink outline-none placeholder:text-muted focus:border-brand/50"
          />
        </div>
        <Select
          label="Distance"
          value={filters.radius === null ? "any" : String(filters.radius)}
          disabled={!hasLocation}
          title={needsZip}
          onChange={(v) => onChange({ radius: v === "any" ? null : Number(v) })}
          options={[
            ...RADIUS_OPTIONS.map((r) => ({ value: String(r), label: `Within ${r} mi` })),
            { value: "any", label: "Any distance" },
          ]}
        />
        <Select
          label="Date"
          value={filters.when}
          onChange={(v) => onChange({ when: v as When })}
          options={WHEN_OPTIONS.map((w) => ({ value: w.id, label: w.label }))}
        />
        <Select
          label="Your age"
          value={filters.age === null ? "" : String(filters.age)}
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
          title={needsZip}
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
              onClick={() => toggleCategory(c.id)}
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
