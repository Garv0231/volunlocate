"use client";

import { Clock, Compass, Heart, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import { useFavorites } from "@/hooks/use-favorites";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import { isCurrent } from "@/lib/opportunities";

/** Saved listings that are still shown, matching the Saved page (0 until known). */
export function useSavedCount(): number {
  const { ids, ready } = useFavorites();
  const now = useNow();
  return ready && now ? getEvents().filter((e) => ids.includes(e.id) && isCurrent(e, now)).length : 0;
}

export function Header() {
  const pathname = usePathname();
  const savedCount = useSavedCount();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
        {/* The logo always goes to the main page, with no filters. The back-to-top
            arrow (BackToTop) returns to the top of the current page instead. */}
        <Link href="/" className="rounded-xl">
          <Logo />
          {/* The name starts with the visible "VolunLocate", so voice control can use it. */}
          <span className="sr-only">, home</span>
        </Link>
        {/* From 640px up, a segmented control; on phones the tab bar (TabBar) takes over
            at the bottom of the screen, within thumb reach. */}
        <nav aria-label="Main" className="hidden items-center gap-0.5 rounded-full border border-line bg-raised p-1 sm:flex">
          <NavLink href="/" icon={Compass} current={pathname === "/"}>
            Explore
          </NavLink>
          {/* Words stay screen-reader-only below 360px, should the nav ever show that narrow. */}
          <NavLink href="/saved" icon={Heart} current={pathname === "/saved"}>
            <span className="max-[359px]:sr-only">Saved</span>
            {savedCount > 0 && (
              <span className="min-w-5 rounded-full bg-surface-hover px-1.5 text-center font-mono text-[11px] leading-5 font-medium text-ink tabular-nums">
                {savedCount}
              </span>
            )}
          </NavLink>
          <NavLink href="/hours" icon={Clock} current={pathname === "/hours"}>
            <span className="max-[359px]:sr-only">Hours</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}

function NavLink({
  href,
  icon: Icon,
  current,
  children,
}: {
  href: string;
  icon: LucideIcon;
  current: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      // The current page is the raised segment; its icon carries the blue.
      className={`flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-[background-color,color,box-shadow] duration-200 ${
        current
          ? "bg-surface text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.5)]"
          : "text-muted hover:bg-surface/60 hover:text-ink"
      }`}
    >
      <Icon aria-hidden className={`size-4 ${current ? "text-brand-strong" : ""}`} />
      {children}
    </Link>
  );
}
