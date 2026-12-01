"use client";

import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { site } from "@/config/site";
import { useNow } from "@/hooks/use-now";
import { groupByDay } from "@/lib/day-groups";
import { getEvents } from "@/lib/events";
import { compareByDate, isCurrent } from "@/lib/opportunities";
import { dateKey, formatTimeRange } from "@/lib/time";
import type { DatedOpportunity } from "@/lib/types";

/**
 * The home page's "Next up": the next day with dated opportunities, how many there
 * are, when the first starts, and a link to that day's listings. Everything comes
 * from the listings themselves; with nothing dated coming up, it isn't shown.
 */
export function NextUp() {
  const now = useNow();
  const day = useMemo(() => {
    if (!now) return null;
    const dated = getEvents()
      .filter((e): e is DatedOpportunity => e.kind === "event" && !e.isCancelled && isCurrent(e, now))
      .sort(compareByDate);
    const first = groupByDay(dated, (e) => e, now, site.timeZone)[0];
    return first?.kind === "day" ? first : null;
  }, [now]);

  if (!now) return <NextUpSkeleton />;
  if (!day) return null;

  const events = day.items;
  // Only events starting that day: one already under way started on an earlier day.
  const confirmed = events.filter((e) => e.timeConfirmed && dateKey(new Date(e.startsAt), e.timeZone) === day.key);
  // Times on the clock, e.g. "9:00 AM", for the earliest announced start.
  const firstStart = confirmed.length
    ? formatTimeRange(new Date(confirmed.map((e) => e.startsAt).sort()[0]), null, site.timeZone)
    : null;
  const organizers = [...new Set(events.map((e) => e.organizer))];
  const photos = events.filter((e) => e.image).slice(0, 4);
  const count = `${events.length} ${events.length === 1 ? "opportunity" : "opportunities"}`;

  return (
    <aside aria-labelledby="next-up-heading" className="rounded-[1.5rem] bg-surface/75 p-5 shadow-float backdrop-blur-xl sm:p-6">
      <h2 id="next-up-heading" className="label-mono text-subtle">
        Next up
      </h2>
      <p className="mt-3 flex items-end gap-3">
        <span className="font-display text-[3.25rem] leading-[0.85] whitespace-nowrap tabular-nums">
          {day.heading.weekday} {day.heading.day}
        </span>
        <span className="pb-0.5 text-sm leading-snug text-muted">
          {/* "This Saturday" when it's close; otherwise the month ("Saturday, December 12" → "December"). */}
          <span className="block text-ink">
            {/\d/.test(day.heading.title) ? day.heading.title.split(", ")[1].replace(/ \d+$/, "") : day.heading.title}
          </span>
          {count}
          {firstStart && <>, from {firstStart}</>}
        </span>
      </p>
      {photos.length > 0 && (
        <div aria-hidden className="mt-5 flex">
          {photos.map((e) => (
            <span key={e.id} className="relative -mr-2.5 size-11 overflow-hidden rounded-xl ring-2 ring-surface">
              <Image src={e.image!.url} alt="" fill sizes="44px" className="object-cover" />
            </span>
          ))}
        </div>
      )}
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4 text-sm">
        <span className="min-w-0 truncate text-muted">
          {organizers.length === 1 ? organizers[0] : `${organizers.length} organizations`}
        </span>
        <Link
          href={`/?date=${day.key}`}
          className="inline-flex shrink-0 items-center gap-1.5 font-medium text-brand-strong underline-offset-4 hover:underline"
        >
          See the day
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </aside>
  );
}

export function NextUpSkeleton() {
  return <div aria-hidden className="h-[13.5rem] animate-pulse rounded-[1.5rem] bg-surface/60" />;
}
