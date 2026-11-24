import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { SavedEvents } from "@/components/saved-events";
import { pageMetadata } from "@/lib/metadata";

// A personal list that's empty for anyone else, so it's kept out of search results.
export const metadata: Metadata = pageMetadata({
  title: "Saved",
  description: "Volunteer opportunities you've saved in this browser.",
  path: "/saved",
  index: false,
});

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
