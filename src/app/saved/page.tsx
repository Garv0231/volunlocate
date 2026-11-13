import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { SavedEvents } from "@/components/saved-events";

export const metadata: Metadata = { title: "Saved" };

export default function SavedPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <PageIntro eyebrow="Your shortlist" title="Saved opportunities">
        <p>Saved on this device only. Clearing your browser data will remove them.</p>
      </PageIntro>
      <SavedEvents />
    </div>
  );
}
