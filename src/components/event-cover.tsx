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
import type { CategoryId } from "@/lib/categories";
import type { VolunteerEvent } from "@/lib/types";

const ART: Record<CategoryId, { icon: LucideIcon; from: string; to: string }> = {
  environment: { icon: Leaf, from: "#1f6b4f", to: "#9fd3a4" },
  hunger: { icon: Utensils, from: "#b3561f", to: "#f4c690" },
  animals: { icon: PawPrint, from: "#6e4f33", to: "#e2c39a" },
  education: { icon: BookOpen, from: "#2e4f9a", to: "#a3bdf0" },
  seniors: { icon: HandHeart, from: "#7d4483", to: "#e4b8e6" },
  health: { icon: HeartPulse, from: "#a3303f", to: "#f2a9b1" },
  community: { icon: Users, from: "#25637f", to: "#9fd4e6" },
};

// Shows the event's image, or generated category artwork when a source
// doesn't provide one (common for real listings).
export function EventCover({
  event,
  sizes,
  priority,
}: {
  event: Pick<VolunteerEvent, "imageUrl" | "category" | "title" | "id">;
  sizes: string;
  priority?: boolean;
}) {
  if (event.imageUrl) {
    // Remote hosts must be allowed in next.config.ts (images.remotePatterns).
    return (
      <Image
        src={event.imageUrl}
        alt=""
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
      />
    );
  }

  const { icon: Icon, from, to } = ART[event.category];
  // Vary the composition per event so neighbouring cards don't look identical.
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
