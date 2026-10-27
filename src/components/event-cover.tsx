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

const ART: Record<CategoryId, { icon: LucideIcon; color: string }> = {
  environment: { icon: Leaf, color: "#1f6b4f" },
  hunger: { icon: Utensils, color: "#b3561f" },
  animals: { icon: PawPrint, color: "#6e4f33" },
  education: { icon: BookOpen, color: "#2e4f9a" },
  seniors: { icon: HandHeart, color: "#7d4483" },
  health: { icon: HeartPulse, color: "#a3303f" },
  community: { icon: Users, color: "#25637f" },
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
  event: Pick<Opportunity, "image" | "category" | "title" | "id">;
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
            className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur hover:bg-black/75"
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

// A flat category color and icon: plainly a stand-in, not a stock graphic.
function CategoryArt({ event }: { event: Pick<Opportunity, "category"> }) {
  const { icon: Icon, color } = ART[event.category];

  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" style={{ backgroundColor: color }}>
      <Icon className="absolute right-6 bottom-6 size-14 text-white/80" strokeWidth={1.5} />
    </div>
  );
}
