"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { button } from "@/components/ui";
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
  // The heart pops only when someone saves, not when saved items load.
  const [pop, setPop] = useState(false);

  function onClick() {
    setPop(!saved);
    toggle(eventId);
  }

  const heart = (
    <Heart
      aria-hidden
      onAnimationEnd={() => setPop(false)}
      className={`${variant === "full" ? "size-4" : "size-[18px]"} transition-colors ${saved ? "fill-current" : ""} ${
        pop ? "motion-safe:animate-[heart-pop_240ms_var(--ease-out-strong)]" : ""
      }`}
    />
  );

  if (variant === "full") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={saved}
        className={`${button.secondary} h-12 w-full ${saved ? "border-brand/50 bg-brand-soft text-brand-strong hover:bg-brand-soft" : ""}`}
      >
        {heart}
        {saved ? "Saved" : "Save for later"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={`Save ${title}`}
      title={saved ? "Saved" : "Save"}
      // A small target, so it shrinks a little more than larger buttons when pressed.
      className={`grid size-10 place-items-center rounded-full border transition-[background-color,border-color,color,scale] duration-150 ease-(--ease-out-strong) motion-safe:active:scale-90 ${
        saved
          ? "border-brand/50 bg-brand-soft text-brand-strong"
          : "border-line-strong bg-bg/80 text-ink hover:border-line-control hover:bg-bg"
      }`}
    >
      {heart}
    </button>
  );
}
