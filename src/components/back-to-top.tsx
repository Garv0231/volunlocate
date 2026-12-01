"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { showBackToTop } from "@/lib/navigation";

// A small arrow in the bottom-right corner that returns to the top of whatever page
// you're on. It appears only after you've scrolled well down. On phones and tablets it
// sits above the listing pages' sticky sign-up bar, and on phones above the tab bar too.
export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setVisible(showBackToTop(window.scrollY, window.innerHeight)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      title="Back to top"
      onClick={() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        // The button disappears at the top, so hand keyboard focus to the first link
        // in the header rather than losing it.
        document.querySelector<HTMLElement>("header a")?.focus({ preventScroll: true });
      }}
      className="press rise fixed right-4 bottom-[calc(var(--tabbar-h)+5.5rem)] z-30 grid size-11 place-items-center rounded-full bg-surface-hover/90 text-ink shadow-float backdrop-blur-md hover:text-brand-strong sm:right-6 lg:bottom-8"
    >
      <ArrowUp aria-hidden className="size-5" />
    </button>
  );
}
