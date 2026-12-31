import Link from "next/link";
import { Logo } from "@/components/logo";
import { Reveal } from "@/components/reveal";
import { site } from "@/config/site";
import { catalogLastVerified } from "@/lib/events";
import { formatLongDate } from "@/lib/time";

export function Footer() {
  const verified = catalogLastVerified();
  return (
    <footer className="mt-24 border-t border-line bg-raised/60">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 sm:py-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-16">
        <Reveal>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">{site.tagline}, for students in {site.region}.</p>
          <nav aria-label="Footer" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link href="/" className="font-medium text-muted transition-colors hover:text-ink">
              Explore
            </Link>
            <Link href="/saved" className="font-medium text-muted transition-colors hover:text-ink">
              Saved
            </Link>
            <Link href="/hours" className="font-medium text-muted transition-colors hover:text-ink">
              Hours
            </Link>
            <Link href="/opportunities" className="font-medium text-muted transition-colors hover:text-ink">
              All opportunities
            </Link>
            <Link href="/about" className="font-medium text-muted transition-colors hover:text-ink">
              About
            </Link>
            <Link href="/privacy" className="font-medium text-muted transition-colors hover:text-ink">
              Privacy
            </Link>
            <Link href="/terms" className="font-medium text-muted transition-colors hover:text-ink">
              Terms
            </Link>
          </nav>
        </Reveal>
        <Reveal index={1}>
          <h2 className="text-sm font-semibold text-ink">About these listings</h2>
          <div className="mt-3 space-y-2.5 text-sm leading-relaxed text-subtle">
            <p>
              Distances are approximate straight-line miles from the center of your ZIP code, not
              driving distances.
            </p>
            <p>
              Always confirm details, age requirements and whether hours count toward your school&apos;s
              service requirement on the organizer&apos;s signup page.
            </p>
            <p>
              Listings are checked against each organization&apos;s official website by hand, and most by
              a daily automatic check too
              {verified && <> (details last confirmed {formatLongDate(new Date(`${verified}T12:00:00Z`), site.timeZone)})</>}
              . Openings can change at any time.{" "}
              {site.name} doesn&apos;t register you for anything: you sign up directly with the
              organization. It isn&apos;t affiliated with the organizations listed, except those marked
              Partner, which have agreed to work with us.
            </p>
          </div>
        </Reveal>
      </div>
    </footer>
  );
}
