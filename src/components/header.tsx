"use client";

import { Clock, Heart } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";
import { useFavorites } from "@/hooks/use-favorites";
import { useNow } from "@/hooks/use-now";
import { getEvents } from "@/lib/events";
import { isCurrent } from "@/lib/opportunities";

export function Header() {
  const pathname = usePathname();
  const { ids, ready } = useFavorites();
  const now = useNow();
  // Count only saved listings that are still shown, matching the Saved page.
  const savedCount =
    ready && now ? getEvents().filter((e) => ids.includes(e.id) && isCurrent(e, now)).length : 0;
  const onSaved = pathname === "/saved";
  const onHours = pathname === "/hours";

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="Home" className="rounded-xl">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1">
          <Link
            href="/hours"
            aria-current={onHours ? "page" : undefined}
            className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
              onHours ? "bg-brand-soft text-brand-strong" : "text-muted hover:bg-surface-muted hover:text-ink"
            }`}
          >
            <Clock aria-hidden className="size-4" />
            Hours
          </Link>
          <Link
            href="/saved"
            aria-current={onSaved ? "page" : undefined}
            className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
              onSaved ? "bg-brand-soft text-brand-strong" : "text-muted hover:bg-surface-muted hover:text-ink"
            }`}
          >
            <Heart aria-hidden className="size-4" />
            Saved
            {savedCount > 0 && (
              <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-xs leading-5 text-on-brand">
                {savedCount}
              </span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
