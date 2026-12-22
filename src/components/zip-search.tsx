"use client";

import { MapPin, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { button } from "@/components/ui";
import { site } from "@/config/site";
import { normalizeZip } from "@/lib/geo";
import { isCoveredZip, lookupZip } from "@/lib/zip";

/** Visible while no ZIP is set; the distance filters reference it. */
export const ZIP_HINT_ID = "zip-hint";

/**
 * The search bar: ZIP code and keyword in one bar with one Search button. On
 * phones the keyword drops to a second row inside the same bar.
 *
 * Search applies the ZIP code (the keyword filters as you type). The keyword field
 * sits inside this form, so Enter there submits it too: with no ZIP code typed
 * that's a no-op rather than an error.
 */
export function ZipSearch({
  zip,
  onChange,
  keyword,
}: {
  zip: string | null;
  onChange: (zip: string | null) => void;
  /** The keyword field (KeywordSearch), shown inside the bar. */
  keyword?: React.ReactNode;
}) {
  const [value, setValue] = useState(zip ?? "");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      // Nothing typed: Search (or Enter in the keyword field) leaves things as they are.
      setError(null);
      return;
    }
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
      {/* Inputs show the site-wide focus ring, so the bar itself only brightens its edge. */}
      <div className="flex flex-wrap items-center rounded-[1.375rem] bg-surface p-1.5 shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_0_0_1px_var(--line-strong),0_24px_48px_-28px_rgb(0_0_0/0.9)] transition-shadow focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_0_0_1px_rgb(61_139_255/0.55),0_24px_48px_-28px_rgb(0_0_0/0.9)] md:flex-nowrap md:rounded-full">
        <div className="relative flex min-w-0 flex-1 items-center md:w-52 md:flex-none">
          <MapPin aria-hidden className="pointer-events-none absolute left-3.5 size-[18px] text-brand-strong" />
          <input
            id="zip"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={10}
            placeholder="Your ZIP code"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "zip-error" : undefined}
            className="h-12 w-full rounded-full bg-transparent pr-11 pl-11 text-base text-ink placeholder:text-subtle"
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
        {keyword && (
          <div className="order-last mt-1.5 w-full border-t border-line pt-1.5 md:order-none md:mt-0 md:w-auto md:min-w-0 md:flex-1 md:border-t-0 md:border-l md:pt-0 md:pl-1.5">
            {keyword}
          </div>
        )}
        <button type="submit" className={`${button.primary} h-12 shrink-0 rounded-full px-5 sm:px-7`}>
          Search
        </button>
      </div>
      {/* One reserved line for an error or, with no ZIP yet, a hint, so nothing shifts. */}
      <div className="mt-2 min-h-5 px-1 text-sm">
        <p id="zip-error" role="alert" className="text-danger">
          {error}
        </p>
        {!error && !zip && (
          <p id={ZIP_HINT_ID} className="text-muted">
            Add a ZIP to filter and sort by distance.{" "}
            <Link href="/privacy" className="font-medium text-brand-strong underline-offset-4 hover:underline">
              Privacy
            </Link>
          </p>
        )}
      </div>
    </form>
  );
}
