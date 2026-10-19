import { site } from "@/config/site";
import { catalogLastVerified } from "@/lib/events";
import { formatLongDate } from "@/lib/time";

export function Footer() {
  const verified = catalogLastVerified();
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-muted sm:grid-cols-[1fr_2fr] sm:px-6">
        <p className="font-medium text-ink">{site.name}</p>
        <div className="space-y-2">
          <p>
            Distances are approximate straight-line miles from the center of your ZIP code, not
            driving distances.
          </p>
          <p>
            Always confirm details, age requirements and whether hours count toward your school&apos;s
            service requirement on the organizer&apos;s signup page.
          </p>
          <p>
            Listings are checked by hand against each organization&apos;s official website
            {verified && <> (last checked {formatLongDate(new Date(`${verified}T12:00:00Z`), site.timeZone)})</>}.{" "}
            {site.name} doesn&apos;t register you for anything: you sign up directly with the
            organization.
          </p>
        </div>
      </div>
    </footer>
  );
}
