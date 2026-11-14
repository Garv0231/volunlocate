"use client";

import { AlertTriangle, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useFavorites } from "@/hooks/use-favorites";

/**
 * Shown once, anywhere on the site, when something was saved but the browser
 * wouldn't store it (storage blocked or full): the heart still fills in for this
 * visit, so without this the list would vanish on reload with no explanation.
 * It stays out of the way under the header, and stays dismissed until the page is
 * reloaded. The Saved page explains the same thing inline, so it isn't shown there.
 */
export function SaveWarning() {
  const pathname = usePathname();
  const { ids, kept } = useFavorites();
  const [dismissed, setDismissed] = useState(false);
  const show = !kept && ids.length > 0 && !dismissed && pathname !== "/saved";

  return (
    // Always in the page, so screen readers announce the message when it appears.
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4 sm:top-[4.5rem]"
    >
      {show && (
        <div className="pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border border-warn/40 bg-warn-soft py-2.5 pr-2 pl-4 text-sm text-warn shadow-card motion-safe:animate-[notice-in_200ms_var(--ease-out-strong)]">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0 py-0.5">
            <span className="font-semibold">Saved for this visit only.</span> This browser isn&apos;t letting
            VolunLocate store data, so your saved list will be gone when you close or reload this tab.
          </p>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss"
            className="-my-0.5 grid size-9 shrink-0 place-items-center rounded-lg transition-colors hover:bg-warn/15"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
