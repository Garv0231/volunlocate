"use client";

import { type ElementType, type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";

/**
 * Fades its content up into place the first time it scrolls into view.
 *
 * Built so that nothing depends on it:
 * - The hidden state is only ever applied in the browser, just before the element
 *   would be painted, so without JavaScript (or before it loads) content is simply
 *   there.
 * - `when="below"` (the default, for content that's in the page's HTML) never hides
 *   something already on screen: only what's still below the fold is animated in.
 *   `when="always"` is for content that appears after the page loads (search
 *   results), which animates in even on screen.
 * - Reduced motion, or a browser without IntersectionObserver: nothing is hidden.
 * - Keyboard focus moving inside reveals it at once.
 * Only opacity and `translate` change, so nothing shifts the layout.
 */
export function Reveal({
  as,
  when = "below",
  index = 0,
  instant,
  className = "",
  children,
  ...rest
}: {
  as?: ElementType;
  when?: "below" | "always";
  /** Position in a row or list, for a short stagger (capped). */
  index?: number;
  /** While this is true, content already on screen isn't animated: it replaces the same prerendered content. */
  instant?: RefObject<boolean>;
  className?: string;
  children: ReactNode;
  id?: string;
  "aria-labelledby"?: string;
}) {
  const Tag: ElementType = as ?? "div";
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const onScreen = rect.top < window.innerHeight && rect.bottom > 0;
    if (onScreen && (when === "below" || instant?.current)) return;

    el.style.setProperty("--reveal-delay", `${Math.min(index, 5) * 45}ms`);
    el.classList.add("reveal-pending");
    const show = () => {
      el.classList.remove("reveal-pending");
      observer.disconnect();
      el.removeEventListener("focusin", show);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) show();
      },
      // A little before it's fully in, so it has settled by the time it's read.
      { rootMargin: "0px 0px -5% 0px", threshold: 0.05 },
    );
    observer.observe(el);
    el.addEventListener("focusin", show);
    return show;
  }, [when, index, instant]);

  return (
    <Tag ref={ref} className={`reveal ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
