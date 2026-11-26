import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { HourTracker, TrackerSkeleton } from "@/components/hour-tracker";
import { PageIntro } from "@/components/page-intro";
import { pageMetadata } from "@/lib/metadata";

// A personal log that's empty for anyone else, like the Saved page, so it's kept out
// of search results (links on it are still followed) and out of the sitemap.
export const metadata: Metadata = pageMetadata({
  title: "Volunteer hours",
  description: "Keep a private, self-reported log of your volunteer hours in this browser.",
  path: "/hours",
  index: false,
});

export default function HoursPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <PageIntro eyebrow="Self-reported log" title="Volunteer hours">
        <p>Keep track of the time you volunteer, see your totals, and work toward a goal.</p>
      </PageIntro>
      <aside
        aria-label="About this log"
        style={{ "--i": 6 } as React.CSSProperties}
        className="rise mb-8 flex max-w-3xl items-start gap-3 rounded-card border border-line bg-surface px-4 py-4 text-sm leading-relaxed text-muted sm:px-5"
      >
        <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-ink" />
        <div className="space-y-2">
          <p>
            <strong className="font-semibold text-ink">Your log is self-reported and stays in this browser.</strong>{" "}
            Entries are stored only on this device. VolunLocate doesn&apos;t send them anywhere, and doesn&apos;t
            verify or certify hours. If your school or program needs proof, ask the organization you volunteered
            with to confirm your hours.
          </p>
          <p>
            Clearing your browser data, using private browsing, or switching to another browser or device can erase
            your entries or leave them behind. Download a backup now and then to keep a copy.
          </p>
        </div>
      </aside>
      {/* The tracker reads ?log=<listing id> (the "Log hours" shortcut), so it renders
          in the browser behind this boundary while the rest of the page is prerendered. */}
      <Suspense fallback={<TrackerSkeleton />}>
        <HourTracker />
      </Suspense>
    </div>
  );
}
