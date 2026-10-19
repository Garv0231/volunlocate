import type { Metadata } from "next";
import { SavedEvents } from "@/components/saved-events";

export const metadata: Metadata = { title: "Saved" };

export default function SavedPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="pt-14 pb-10">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Saved opportunities
        </h1>
        <p className="mt-3 text-muted">
          Saved on this device only. Clearing your browser data will remove them.
        </p>
      </section>
      <SavedEvents />
    </div>
  );
}
