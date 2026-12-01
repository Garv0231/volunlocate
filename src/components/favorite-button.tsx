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
        className={`${button.secondary} h-12 w-full ${saved ? "bg-brand-soft text-brand-strong shadow-[inset_0_0_0_1px_rgb(61_139_255/0.5)] hover:bg-brand-soft" : ""}`}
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
      // Frosted, so it reads on any photo.
      className={`grid size-10 place-items-center rounded-full backdrop-blur-md transition-[background-color,color,scale] duration-150 ease-(--ease-out-strong) motion-safe:active:scale-90 ${
        saved ? "bg-bg/70 text-brand" : "bg-bg/60 text-ink hover:bg-bg/85"
      }`}
    >
      {heart}
    </button>
  );
}
