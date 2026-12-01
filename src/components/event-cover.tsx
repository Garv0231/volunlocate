"use client";

import {
  BookOpen,
  HeartPulse,
  Leaf,
  PawPrint,
  Users,
  Utensils,
  HandHeart,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import { useState, ViewTransition } from "react";
import type { CategoryId } from "@/lib/categories";
import type { Opportunity } from "@/lib/types";

// A muted tint per category, laid over charcoal, so artwork reads as one
// family across the grid rather than a set of bright color blocks.
const ART: Record<CategoryId, { icon: LucideIcon; tint: string }> = {
  environment: { icon: Leaf, tint: "52 168 120" },
  hunger: { icon: Utensils, tint: "232 140 60" },
  animals: { icon: PawPrint, tint: "205 155 105" },
  education: { icon: BookOpen, tint: "90 135 255" },
  seniors: { icon: HandHeart, tint: "170 125 235" },
  health: { icon: HeartPulse, tint: "235 95 115" },
  community: { icon: Users, tint: "60 170 225" },
};

/** A category's tint as "R G B", for color that matches its stand-in cover. */
export function categoryTint(category: CategoryId): string {
  return ART[category].tint;
}

// Shows the organization's photo for the listing, or generated category
// artwork when there is no verified photo or it fails to load (so a broken
// image icon is never shown).
//
// With `morph`, the cover carries over between a listing's card and its page: the
// same name on both lets React's <ViewTransition> animate one into the other
// during navigation (see .cover-morph in globals.css). Browsers without view
// transitions, and reduced motion, simply navigate.
export function EventCover({
  event,
  sizes,
  priority,
  showCredit = false,
  morph = false,
}: {
  event: Pick<Opportunity, "image" | "category" | "title" | "id" | "organizer">;
  sizes: string;
  priority?: boolean;
  /** Show a "Photo: …" credit linking to the photo's source page. */
  showCredit?: boolean;
  morph?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const shared = (content: React.ReactNode) =>
    morph ? (
      <ViewTransition name={`cover-${event.id}`} share="cover-morph" default="none">
        <div className="absolute inset-0">{content}</div>
      </ViewTransition>
    ) : (
      content
    );

  if (event.image && !failed) {
    // Allowed hosts are listed in src/config/image-sources.ts.
    return (
      <>
        {shared(
          <Image
            src={event.image.url}
            alt={event.image.alt}
            fill
            sizes={sizes}
            priority={priority}
            className="object-cover"
            onError={() => setFailed(true)}
          />,
        )}
        {showCredit && (
          <a
            href={event.image.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute right-3 bottom-3 rounded-full bg-bg/70 px-2.5 py-1 text-[11px] font-medium text-ink backdrop-blur-md transition-colors hover:bg-bg"
          >
            Photo: {event.image.credit}
            <span className="sr-only"> (opens the source page in a new tab)</span>
          </a>
        )}
      </>
    );
  }

  return shared(<CategoryArt event={event} />);
}

// Plainly a stand-in, not a stock graphic: a "poster" in the listing's category
// tint, with the site's contour lines (each listing gets its own crop of them),
// the category icon and, where there's room, the organizer's name. Container
// queries size it to its box: a small thumbnail, a card or the detail hero.
function CategoryArt({ event }: { event: Pick<Opportunity, "category" | "organizer" | "id"> }) {
  const { icon: Icon, tint } = ART[event.category];
  // A stable crop per listing, so neighboring posters don't look identical.
  const hash = [...event.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const crop = `${hash % 100}% ${(hash >> 7) % 100}%`;

  return (
    <div
      aria-hidden
      className="@container absolute inset-0 overflow-hidden bg-surface-muted"
      style={{
        backgroundImage: `radial-gradient(130% 110% at 100% 100%, rgb(${tint} / 0.22) 0%, transparent 60%), linear-gradient(160deg, var(--surface-muted) 0%, var(--bg) 100%)`,
      }}
    >
      <div
        className="contours absolute inset-0 transition-transform duration-700 ease-(--ease-out-strong) motion-safe:group-hover:scale-[1.04]"
        style={{ color: `rgb(${tint} / 0.42)`, maskSize: "260% auto", maskPosition: crop }}
      />
      <span
        className="absolute top-1/2 left-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center @min-[12rem]:top-auto @min-[12rem]:right-4 @min-[12rem]:bottom-4 @min-[12rem]:left-auto @min-[12rem]:size-14 @min-[12rem]:translate-x-0 @min-[12rem]:translate-y-0 @min-[12rem]:rounded-2xl @min-[40rem]:size-20"
        style={{ color: `rgb(${tint})`, backgroundColor: `rgb(${tint} / 0.14)` }}
      >
        <Icon className="size-8 @min-[12rem]:size-7 @min-[40rem]:size-10" strokeWidth={1.5} />
      </span>
      <span
        className="absolute bottom-5 left-4 hidden max-w-[60%] font-mono text-[11px] leading-snug font-medium tracking-[0.06em] uppercase @min-[12rem]:line-clamp-2"
        style={{ color: `color-mix(in srgb, rgb(${tint}) 55%, var(--ink))` }}
      >
        {event.organizer}
      </span>
    </div>
  );
}
