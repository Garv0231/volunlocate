import { Compass, Heart } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { button, size } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

// Shown for URLs that match no route, and for event pages whose ID isn't in the
// catalog (e.g. an event that ended and was removed). Next.js adds a noindex tag
// either way; docs/maintaining.md "How it works" explains the HTTP status for unknown event IDs.
export default function NotFound() {
  return (
    <div className="relative isolate">
      {/* Contour lines, as on a map, fading into the page. Decorative only. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] overflow-hidden">
        <div className="contours absolute inset-0 text-brand/[0.16] [mask-position:55%_40%]" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-linear-to-b from-transparent to-bg" />
      </div>
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 pt-16 pb-8 text-center sm:px-6 sm:pt-24">
        <div className="grid size-14 place-items-center rounded-2xl bg-surface text-muted shadow-float">
          <Compass aria-hidden className="size-6" />
        </div>
        <p className="label-mono mt-6 text-subtle">Error 404</p>
        <h1 className="font-display mt-2 text-[2.5rem] leading-[1.02] text-balance text-ink sm:text-6xl">Page not found</h1>
        <p className="mt-4 text-base text-pretty text-muted sm:text-lg">
          We couldn&apos;t find that page. If you followed a link to an opportunity, it may have ended or been
          removed, or the link may be mistyped.
        </p>
        <div className="mt-8 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Link href="/" className={`${button.primary} ${size.md}`}>
            <Compass aria-hidden className="size-4" />
            Browse opportunities
          </Link>
          <Link href="/saved" className={`${button.secondary} ${size.md}`}>
            <Heart aria-hidden className="size-4" />
            Your saved list
          </Link>
        </div>
      </div>
    </div>
  );
}
