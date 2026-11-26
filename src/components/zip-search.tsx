"use client";

import { LocateFixed, X } from "lucide-react";
import { useState } from "react";
import { button } from "@/components/ui";
import { site } from "@/config/site";
import { normalizeZip } from "@/lib/geo";
import { isCoveredZip, lookupZip } from "@/lib/zip";

/** Visible while no ZIP is set; the distance filters reference it. */
export const ZIP_HINT_ID = "zip-hint";

export function ZipSearch({
  zip,
  onChange,
}: {
  zip: string | null;
  onChange: (zip: string | null) => void;
}) {
  const [value, setValue] = useState(zip ?? "");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeZip(value);
    if (!normalized) {
      setError("Enter a 5-digit ZIP code, like 30009.");
      return;
    }
    if (!lookupZip(normalized)) {
      // Census data has no location for PO-box-only ZIPs, such as 30023 in Alpharetta.
      setError(
        isCoveredZip(normalized)
          ? `We couldn't find a location for ${normalized}. It may be a PO box ZIP; try the ZIP code for your home address.`
          : `${normalized} is outside the area ${site.name} covers right now (Georgia).`,
      );
      return;
    }
    setError(null);
    setValue(normalized);
    onChange(normalized);
  }

  function clear() {
    setValue("");
    setError(null);
    onChange(null);
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor="zip" className="sr-only">
        Your ZIP code
      </label>
      {/* The input shows the site-wide focus ring, so the box itself doesn't change on focus. */}
      <div className="flex gap-2 rounded-2xl border border-line-control bg-surface-muted p-1.5 transition-colors focus-within:border-brand/80 hover:border-line-control-hover">
        <div className="relative flex flex-1 items-center">
          <LocateFixed aria-hidden className="pointer-events-none absolute left-3 size-5 text-muted" />
          <input
            id="zip"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={10}
            placeholder="Enter your ZIP code"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "zip-error" : undefined}
            className="h-12 w-full rounded-xl bg-transparent pr-12 pl-11 text-base text-ink placeholder:text-subtle"
          />
          {zip && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear ZIP code"
              className="absolute right-1 grid size-10 place-items-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className={`${button.primary} h-12 shrink-0 px-5 sm:px-7`}
        >
          Search
        </button>
      </div>
      {/* One reserved line for an error or, with no ZIP yet, a hint, so nothing shifts. */}
      <div className="mt-2 min-h-5 text-sm">
        <p id="zip-error" role="alert" className="text-danger">
          {error}
        </p>
        {!error && !zip && (
          <p id={ZIP_HINT_ID} className="text-muted">
            Add a ZIP to filter and sort by distance.
          </p>
        )}
      </div>
    </form>
  );
}
