"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { EventCard } from "@/components/event-card";
import { ResultsSkeleton } from "@/components/skeletons";
import { useFavorites } from "@/hooks/use-favorites";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import { compareByDate, isCurrent } from "@/lib/opportunities";

export function SavedEvents() {
  const now = useNow();
  const { ids, ready, toggle } = useFavorites();

  if (!now || !ready) return <ResultsSkeleton count={3} />;

  const events = getEvents()
    .filter((e) => ids.includes(e.id))
    .sort((a, b) => compareByDate(a, b) || a.title.localeCompare(b.title));
  const upcoming = events.filter((e) => isCurrent(e, now));
  const unavailable = ids.filter((id) => !upcoming.some((e) => e.id === id));

  if (ids.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
        <Heart aria-hidden className="size-8 text-muted" />
        <p className="mt-3 font-medium text-ink">No saved opportunities yet</p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          Tap the heart on any opportunity to keep it here for later.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-full bg-brand px-5 py-2 text-sm font-medium text-on-brand hover:bg-brand-strong"
        >
          Browse opportunities
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {unavailable.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-muted px-4 py-3 text-sm text-muted">
          <span>
            {unavailable.length} saved {unavailable.length === 1 ? "opportunity is" : "opportunities are"} no
            longer listed.
          </span>
          <button
            type="button"
            onClick={() => unavailable.forEach(toggle)}
            className="font-medium text-brand hover:underline"
          >
            Clear {unavailable.length === 1 ? "it" : "them"}
          </button>
        </div>
      )}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {upcoming.map((event) => (
          <li key={event.id} className="flex">
            <EventCard event={event} distance={null} href={`/events/${event.id}`} now={now} />
          </li>
        ))}
      </ul>
    </div>
  );
}
