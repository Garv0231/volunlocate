"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { CategoryChips, FilterSelects } from "@/components/filter-bar";
import { button, chip } from "@/components/ui";
import type { CategoryFacet, FilterPatch, Filters, RadiusChoice } from "@/lib/filters";

const SHEET_ZIP_HINT_ID = "sheet-zip-hint";

/**
 * Phones only: a "Filters" button that opens every filter in a bottom sheet.
 * Built on <dialog>, so focus stays inside while it's open, the page behind is
 * inert and Escape closes it. Changes apply as they're made, so the button at
 * the bottom just closes the sheet and shows the matching count.
 */
export function FilterSheet({
  filters,
  hasLocation,
  facets,
  radiusChoices,
  today,
  resultCount,
  activeCount,
  onChange,
  onReset,
  className = "",
}: {
  filters: Filters;
  hasLocation: boolean;
  facets: CategoryFacet[] | null;
  radiusChoices: RadiusChoice[] | null;
  today: string | null;
  resultCount: number | null;
  /** Filters set inside the sheet, shown on the button. */
  activeCount: number;
  onChange: (patch: FilterPatch) => void;
  onReset: () => void;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previousOverflow = useRef<string | null>(null);

  function lockScroll() {
    const root = document.documentElement;
    previousOverflow.current = root.style.overflow;
    root.style.overflow = "hidden";
  }
  function unlockScroll() {
    if (previousOverflow.current === null) return;
    document.documentElement.style.overflow = previousOverflow.current;
    previousOverflow.current = null;
  }
  // Never leave the page unscrollable if the sheet goes away while open.
  useEffect(() => unlockScroll, []);

  function open() {
    const d = dialog.current;
    if (!d || d.open) return;
    lockScroll();
    d.showModal();
  }

  const close = () => dialog.current?.close();

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        className={`${chip(activeCount > 0)} ${className}`}
      >
        <SlidersHorizontal aria-hidden className="size-4" />
        Filters
        {activeCount > 0 && (
          <span className="min-w-5 rounded-full bg-brand px-1.5 text-center font-mono text-[11px] leading-5 text-on-brand tabular-nums">
            {activeCount}
            <span className="sr-only"> active</span>
          </span>
        )}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="filter-sheet-title"
        // Closing by any route (button, Escape, backdrop) restores scrolling and
        // returns focus to the button that opened the sheet.
        onClose={() => {
          unlockScroll();
          trigger.current?.focus();
        }}
        // A tap on the backdrop lands on the dialog element itself.
        // Motion: it slides up from below on open and back down on close (the same
        // path). Closing animates because display and overlay transition discretely,
        // which keeps the sheet and its backdrop on screen until the slide ends;
        // browsers without that support close instantly, as before.
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-[1.75rem] border-t border-line-strong bg-surface-lift p-0 text-ink shadow-float translate-y-full transition-[translate,display,overlay] transition-discrete duration-300 ease-(--ease-out-strong) backdrop:bg-black/60 backdrop:opacity-0 backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-300 open:flex open:translate-y-0 open:flex-col open:backdrop:opacity-100 starting:open:translate-y-full starting:open:backdrop:opacity-0 motion-reduce:transition-none motion-reduce:backdrop:transition-none"
      >
        {/* A grabber, as on native sheets: it says "this came up from below". */}
        <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-control" />
        <div className="flex items-center justify-between border-b border-line px-5 pt-1 pb-3">
          <h2 id="filter-sheet-title" className="font-display text-xl">
            Filters
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close filters"
            className="-mr-2 grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6">
          {!hasLocation && (
            <p id={SHEET_ZIP_HINT_ID} className="mb-4 rounded-xl bg-surface-muted px-3 py-2.5 text-sm text-muted">
              Add your ZIP code to filter and sort by distance.
            </p>
          )}
          <FilterSelects
            filters={filters}
            hasLocation={hasLocation}
            radiusChoices={radiusChoices}
            today={today}
            onChange={onChange}
            zipHintId={SHEET_ZIP_HINT_ID}
            showLabels
            // Two columns keep every filter in view on a phone; sorting spans both.
            className="grid grid-cols-2 gap-x-3 gap-y-4 [&>*:last-child]:col-span-2"
          />
          <h3 className="label-mono mt-6 text-subtle">Categories</h3>
          <CategoryChips facets={facets} onChange={onChange} className="mt-2 flex flex-wrap gap-2" />
        </div>

        <div className="flex gap-3 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onReset}
            disabled={activeCount === 0}
            className={`${button.secondary} h-12 px-5`}
          >
            Clear all
          </button>
          <button type="button" onClick={close} className={`${button.primary} h-12 flex-1`}>
            {resultCount === null
              ? "Show results"
              : `Show ${resultCount} ${resultCount === 1 ? "result" : "results"}`}
          </button>
        </div>
      </dialog>
    </>
  );
}
