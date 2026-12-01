"use client";

import { Clock, Heart, History } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { EventCard } from "@/components/event-card";
import { DaySection } from "@/components/explorer";
import { Reveal } from "@/components/reveal";
import { Notice } from "@/components/notice";
import { ResultsSkeleton } from "@/components/skeletons";
import { button, size, textLink } from "@/components/ui";
import { useFavorites } from "@/hooks/use-favorites";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import { site } from "@/config/site";
import { groupByDay } from "@/lib/day-groups";
import { canLogHours, logHoursHref } from "@/lib/hours-prefill";
import { hiddenSummary, savedView } from "@/lib/saved";

export function SavedEvents() {
  const now = useNow();
  const { ids, ready, toggle, kept } = useFavorites();

  if (!now || !ready) return <ResultsSkeleton count={3} />;

  // Said up front, even with nothing saved yet, so nobody builds a list that won't last.
  const storageWarning = !kept && (
    <Notice role="status" className="mb-4">
      This browser isn&apos;t letting VolunLocate store data, so saved opportunities are kept only until this tab is
      closed or reloaded. Private browsing or blocked site data can cause this.
    </Notice>
  );

  if (ids.length === 0) {
    return (
      <>
        {storageWarning}
        <EmptyState
          icon={<Heart aria-hidden />}
          title="No saved opportunities yet"
          actions={
            <Link href="/" className={`${button.primary} ${size.md}`}>
              Browse opportunities
            </Link>
          }
        >
          Tap the heart on any opportunity to keep it here for later. No account needed.
        </EmptyState>
      </>
    );
  }

  const view = savedView(ids, getEvents(), now);
  const hidden = hiddenSummary(view);
  const shown = view.events.length + view.ongoing.length;
  const clearHidden = () => view.hiddenIds.forEach(toggle);

  // Everything saved has ended or been removed: say so instead of an empty grid.
  if (shown === 0) {
    return (
      <>
        {storageWarning}
        <EmptyState
          icon={<History aria-hidden />}
          title="Nothing you saved is coming up"
          actions={
            <>
              <Link href="/" className={`${button.primary} ${size.md}`}>
                Browse opportunities
              </Link>
              <button type="button" onClick={clearHidden} className={`${button.secondary} ${size.md}`}>
                Clear {view.hiddenIds.length === 1 ? "it" : "them"}
              </button>
            </>
          }
        >
          {hidden}
        </EmptyState>
      </>
    );
  }

  return (
    <div className="border-t border-line pt-5 md:pt-6">
      {storageWarning}
      {/* The list's heading (h2), so the cards' titles (h3) sit under it. */}
      <h2 aria-live="polite" aria-atomic="true" className="text-sm font-normal text-muted">
        <span className="font-semibold text-ink">
          {shown} saved {shown === 1 ? "opportunity" : "opportunities"}
        </span>
        {view.events.length > 0 && view.ongoing.length > 0 && (
          <>
            {" "}
            · {view.events.length} {view.events.length === 1 ? "dated event" : "dated events"}, {view.ongoing.length}{" "}
            ongoing {view.ongoing.length === 1 ? "role" : "roles"}
          </>
        )}
      </h2>

      {hidden && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-raised px-4 py-3 text-sm text-muted shadow-[inset_0_0_0_1px_var(--line)]">
          <span className="flex items-start gap-2">
            <History aria-hidden className="mt-0.5 size-4 shrink-0 text-subtle" />
            {hidden}
          </span>
          <button type="button" onClick={clearHidden} className={`${textLink} -my-2 py-2`}>
            Clear {view.hiddenIds.length === 1 ? "it" : "them"}
          </button>
        </div>
      )}

      {/* Events soonest first and then ongoing roles, under day headings, as on the homepage. */}
      {groupByDay([...view.events, ...view.ongoing], (e) => e, now, site.timeZone).map((group) => (
        <DaySection key={group.key} group={group} total={group.items.length}>
          {group.items.map((event, i) => (
            <Reveal as="li" when="always" index={(i % 3) + Math.floor(i / 3)} key={event.id} className="flex flex-col gap-2">
              <EventCard event={event} distance={null} href={`/events/${event.id}`} now={now} underDay headingLevel={4} />
              {/* Once you've volunteered (an ongoing role, or an event that has started),
                  open the hour tracker with this opportunity filled in. */}
              {canLogHours(event, now) && (
                <Link href={logHoursHref(event.id)} className={`${button.secondary} ${size.sm} self-start`}>
                  <Clock aria-hidden className="size-4" />
                  Log hours<span className="sr-only"> for {event.title}</span>
                </Link>
              )}
            </Reveal>
          ))}
        </DaySection>
      ))}
    </div>
  );
}
