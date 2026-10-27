"use client";

import { Heart } from "lucide-react";
import { useFavorites } from "@/hooks/use-favorites";

export function FavoriteButton({
  eventId,
  title,
  variant = "icon",
}: {
  eventId: string;
  title: string;
  variant?: "icon" | "full";
}) {
  const { isFavorite, toggle } = useFavorites();
  const saved = isFavorite(eventId);

  if (variant === "full") {
    return (
      <button
        type="button"
        onClick={() => toggle(eventId)}
        aria-pressed={saved}
        className={`press flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
          saved
            ? "border-brand/30 bg-brand-soft text-brand-strong"
            : "border-line bg-surface text-ink hover:bg-surface-muted"
        }`}
      >
        <Heart aria-hidden className={`size-4 ${saved ? "fill-current" : ""}`} />
        {saved ? "Saved" : "Save for later"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => toggle(eventId)}
      aria-pressed={saved}
      aria-label={`Save ${title}`}
      title={saved ? "Saved" : "Save"}
      // A small target, so it shrinks a little more than larger buttons when pressed.
      className="grid size-10 place-items-center rounded-full bg-white/90 text-neutral-800 shadow-sm backdrop-blur transition-[background-color,scale] duration-150 ease-(--ease-out-strong) hover:bg-white motion-safe:hover:scale-105 motion-safe:active:scale-90"
    >
      <Heart
        aria-hidden
        className={`size-[18px] transition-colors ${saved ? "fill-rose-500 text-rose-500" : ""}`}
      />
    </button>
  );
}
