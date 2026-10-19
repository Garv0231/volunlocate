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

const ART: Record<CategoryId, { icon: LucideIcon; from: string; to: string }> = {
  environment: { icon: Leaf, from: "#1f6b4f", to: "#9fd3a4" },
  hunger: { icon: Utensils, from: "#b3561f", to: "#f4c690" },
  animals: { icon: PawPrint, from: "#6e4f33", to: "#e2c39a" },
  education: { icon: BookOpen, from: "#2e4f9a", to: "#a3bdf0" },
  seniors: { icon: HandHeart, from: "#7d4483", to: "#e4b8e6" },
  health: { icon: HeartPulse, from: "#a3303f", to: "#f2a9b1" },
  community: { icon: Users, from: "#25637f", to: "#9fd4e6" },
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

function CategoryArt({ event }: { event: Pick<Opportunity, "category" | "id"> }) {
  const { icon: Icon, from, to } = ART[event.category];
  // Vary the composition per listing so neighbouring cards don't look identical.
  const seed = [...event.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const x = 20 + (seed % 60);
  const y = 15 + ((seed >> 3) % 50);

  return (
    <div
      aria-hidden
      className="absolute inset-0 overflow-hidden"
      style={{
        background: `radial-gradient(circle at ${x}% ${y}%, ${to} 0%, transparent 60%), linear-gradient(135deg, ${from}, ${to})`,
      }}
    >
      <div className="absolute -right-6 -bottom-8 size-40 rounded-full border border-white/25" />
      <div className="absolute -right-16 -bottom-20 size-64 rounded-full border border-white/15" />
      <Icon className="absolute right-6 bottom-6 size-16 text-white/85" strokeWidth={1.5} />
    </div>
  );
}
