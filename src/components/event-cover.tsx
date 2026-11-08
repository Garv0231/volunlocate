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
import { useState } from "react";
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

// Shows the organization's photo for the listing, or generated category
// artwork when there is no verified photo or it fails to load (so a broken
// image icon is never shown).
export function EventCover({
  event,
  sizes,
  priority,
  showCredit = false,
}: {
  event: Pick<Opportunity, "image" | "category" | "title" | "id" | "organizer">;
  sizes: string;
  priority?: boolean;
  /** Show a "Photo: …" credit linking to the photo's source page. */
  showCredit?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (event.image && !failed) {
    // Allowed hosts are listed in src/config/image-sources.ts.
    return (
      <>
        <Image
          src={event.image.url}
          alt={event.image.alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
          onError={() => setFailed(true)}
        />
        {showCredit && (
          <a
            href={event.image.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute right-3 bottom-3 rounded-full border border-line-strong bg-bg/80 px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:bg-bg"
          >
            Photo: {event.image.credit}
            <span className="sr-only"> (opens the source page in a new tab)</span>
          </a>
        )}
      </>
    );
  }

  return <CategoryArt event={event} />;
}

// Plainly a stand-in, not a stock graphic: a tinted charcoal panel with the
// category icon and, where there's room, the organizer's name. Container
// queries size it to its box: a small thumbnail, a card or the detail hero.
function CategoryArt({ event }: { event: Pick<Opportunity, "category" | "organizer"> }) {
  const { icon: Icon, tint } = ART[event.category];

  return (
    <div
      aria-hidden
      className="@container absolute inset-0 overflow-hidden bg-surface-muted"
      style={{
        backgroundImage: `radial-gradient(120% 100% at 100% 100%, rgb(${tint} / 0.34) 0%, transparent 62%), linear-gradient(160deg, var(--surface-muted) 0%, var(--bg) 100%)`,
      }}
    >
      <Icon
        className="absolute top-1/2 left-1/2 size-10 -translate-x-1/2 -translate-y-1/2 transition-transform duration-500 ease-(--ease-out-strong) motion-safe:group-hover:scale-105 @min-[12rem]:top-auto @min-[12rem]:right-5 @min-[12rem]:bottom-5 @min-[12rem]:left-auto @min-[12rem]:size-20 @min-[12rem]:translate-x-0 @min-[12rem]:translate-y-0 @min-[40rem]:size-28"
        style={{ color: `rgb(${tint} / 0.75)` }}
        strokeWidth={1.25}
      />
      <span className="label-mono absolute bottom-4 left-4 hidden max-w-[60%] truncate text-muted @min-[12rem]:block">
        {event.organizer}
      </span>
    </div>
  );
}
