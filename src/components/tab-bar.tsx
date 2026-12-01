"use client";

import { Clock, Compass, Heart, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSavedCount } from "@/components/header";

// Phones only (under 640px): Explore, Saved and Hours in a bar at the bottom of
// the screen, within thumb reach, the way phone apps do it. The header keeps the
// logo, which still goes home. The body is padded by --tabbar-h (globals.css), so
// nothing ends up underneath, and the listing pages' sign-up bar sits on top of it.
export function TabBar() {
  const pathname = usePathname();
  const savedCount = useSavedCount();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line-strong bg-[rgb(14_17_22/0.88)] pb-[env(safe-area-inset-bottom)] backdrop-blur-lg sm:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-md grid-cols-3 px-2">
        <Tab href="/" icon={Compass} current={pathname === "/"}>
          Explore
        </Tab>
        <Tab href="/saved" icon={Heart} current={pathname === "/saved"} badge={savedCount}>
          Saved
        </Tab>
        <Tab href="/hours" icon={Clock} current={pathname === "/hours"}>
          Hours
        </Tab>
      </ul>
    </nav>
  );
}

function Tab({
  href,
  icon: Icon,
  current,
  badge = 0,
  children,
}: {
  href: string;
  icon: LucideIcon;
  current: boolean;
  badge?: number;
  children: string;
}) {
  return (
    <li className="flex">
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        className={`press flex flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] leading-none font-medium ${
          current ? "text-brand-strong" : "text-subtle hover:text-ink"
        }`}
      >
        <span className="relative">
          <Icon aria-hidden className={`size-[22px] ${current && href === "/saved" ? "fill-current" : ""}`} strokeWidth={current ? 2.25 : 2} />
          {badge > 0 && (
            <span aria-hidden className="absolute -top-1.5 left-3.5 min-w-4 rounded-full bg-surface-hover px-1 text-center font-mono text-[10px] leading-4 text-ink tabular-nums">
              {badge}
            </span>
          )}
        </span>
        {/* The name starts with the visible word, then the count: "Saved (3)". */}
        <span>
          {children}
          {badge > 0 && <span className="sr-only"> ({badge})</span>}
        </span>
      </Link>
    </li>
  );
}
