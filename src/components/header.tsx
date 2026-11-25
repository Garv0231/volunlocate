"use client";

import { Clock, Compass, Heart, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import { useFavorites } from "@/hooks/use-favorites";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import { logoScrollsToTop } from "@/lib/navigation";
import { isCurrent } from "@/lib/opportunities";

export function Header() {
  const pathname = usePathname();
  const { ids, ready } = useFavorites();
  const now = useNow();
  // Count only saved listings that are still shown, matching the Saved page.
  const savedCount =
    ready && now ? getEvents().filter((e) => ids.includes(e.id) && isCurrent(e, now)).length : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
        {/* On the home page the logo scrolls back to the top (keeping the current
            search); elsewhere it's a normal link home. */}
        <Link
          href="/"
          aria-label="Home"
          className="rounded-xl"
          onClick={(e) => {
            if (!logoScrollsToTop(pathname, e)) return;
            e.preventDefault();
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
          }}
        >
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          {/* On phones the logo is the way back to search, so Explore is desktop-only. */}
          <NavLink href="/" icon={Compass} current={pathname === "/"} className="hidden sm:flex">
            Explore
          </NavLink>
          <NavLink href="/saved" icon={Heart} current={pathname === "/saved"}>
            Saved
            {savedCount > 0 && (
              <span className="min-w-5 rounded-full bg-surface-hover px-1.5 text-center font-mono text-[11px] leading-5 font-medium text-ink tabular-nums">
                {savedCount}
              </span>
            )}
          </NavLink>
          <NavLink href="/hours" icon={Clock} current={pathname === "/hours"}>
            Hours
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
  className = "flex",
  children,
}: {
  href: string;
  icon: LucideIcon;
  current: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      // The current page gets a blue bar under its label rather than a filled pill.
      className={`${className} relative h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0.5 after:h-0.5 after:rounded-full after:transition-colors sm:h-10 ${
        current
          ? "text-ink after:bg-brand"
          : "text-muted after:bg-transparent hover:bg-surface-hover hover:text-ink"
      }`}
    >
      <Icon aria-hidden className={`size-4 ${current ? "text-brand-strong" : ""}`} />
      {children}
    </Link>
  );
}
