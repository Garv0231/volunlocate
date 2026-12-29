import { BadgeCheck, Clock, ExternalLink, Lock, MapPin, ShieldQuestion, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { button, size, textLink } from "@/components/ui";
import { site } from "@/config/site";
import { reportEmail } from "@/config/site-url";
import { pageMetadata } from "@/lib/metadata";

// What VolunLocate is, how listings are checked, and what happens to your data.
// Everything here describes how the site actually works; keep it in step with the code.
export const metadata: Metadata = pageMetadata({
  title: "About",
  description: `How ${site.name} finds and checks student volunteer opportunities in ${site.region}, what its labels mean, and what it does with your information.`,
  path: "/about",
});

// Sections read like a short guide: hairlines between them, no boxes.
function Section({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-6">
      <h2 className="font-display flex items-center gap-3 text-[1.375rem] text-ink">
        <Icon aria-hidden className="size-5 shrink-0 text-subtle" />
        {title}
      </h2>
      <div className="mt-3 max-w-prose space-y-3 text-[0.9375rem] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  const email = reportEmail();
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <PageIntro eyebrow={`About ${site.name}`} title={`How ${site.name} works`}>
        <p>
          {site.name} is a free directory of volunteer opportunities for students in {site.region}. It
          brings local organizations&apos; opportunities into one place, with dates, places, ages and how to
          sign up.
        </p>
      </PageIntro>

      <div className="grid gap-x-14 gap-y-10 md:grid-cols-2">
        <Section icon={BadgeCheck} title="How listings are checked">
          <p>
            Every listing comes from the organization&apos;s own website. Most are checked by hand; some are found
            by a weekly scan of official event pages that allow it. A daily automatic check re-reads most of those
            pages to confirm the details still match. The others, such as pages that don&apos;t allow automated
            visits, are checked again by hand, so each listing shows when it was last checked.
          </p>
          <p>
            Nothing is filled in by guesswork. When an organization doesn&apos;t publish something, such as an age
            requirement or which shifts are open, the listing says so instead of assuming.
          </p>
        </Section>

        <Section icon={ShieldQuestion} title="What the labels mean">
          <p>
            <strong className="font-semibold text-ink">Sign-up open</strong> means the organization&apos;s page
            showed open sign-up when it was last checked, and the button is solid blue.{" "}
            <strong className="font-semibold text-ink">Openings not confirmed</strong> means we couldn&apos;t
            confirm current openings (often because sign-up happens in a portal we can&apos;t read), so the button
            is outlined. Check the organization&apos;s page either way.
          </p>
          <p>
            Locations are exact when the organization gives an address, approximate when it only names an area,
            and marked when it hasn&apos;t announced one yet.
          </p>
        </Section>

        <Section icon={MapPin} title="Signing up, ages and service hours">
          <p>
            {site.name} doesn&apos;t register you for anything. You sign up directly with the organization, on its
            website or sign-up page.
          </p>
          <p>
            Age rules and whether hours count toward your school&apos;s requirement are set by each organization
            and school. Confirm them before you go, and ask the organization how it documents hours if you need
            proof.
          </p>
        </Section>

        <Section icon={Lock} title="Your privacy">
          <p>
            There are no accounts and no advertising trackers. Opportunities you save and the hours you log are
            stored only in your browser on this device; {site.name} never receives them. Clearing your browser data
            removes them, so download a backup of your hours now and then.
          </p>
          <p>
            To see how many people use the site, {site.name} counts page visits with Vercel Web Analytics. {site.name}{" "}
            sets no cookies for it. Each visit records the page&apos;s address with everything after the
            &ldquo;?&rdquo; removed, so your ZIP code, searches and filters aren&apos;t included, along with the page
            that linked to it, an approximate location (country, region and city), and your browser, operating system
            and type of device. Visitors are counted with a code Vercel makes from the request, which it discards
            after 24 hours. It isn&apos;t tied to you or your IP address.
          </p>
          <p>
            Your ZIP code is used to sort results by distance and stays in the page address so you can bookmark
            a search. Like any website, the host ({site.name} runs on Vercel) processes
            standard request logs, which include the address of the page you load. The{" "}
            <Link href="/privacy" className={textLink}>
              privacy page
            </Link>{" "}
            has the full details.
          </p>
        </Section>

        <Section icon={Clock} title="Volunteer hours log">
          <p>
            The hours log is self-reported. {site.name} doesn&apos;t verify or certify hours, so if your school or
            program needs proof, ask the organization you volunteered with to confirm them.
          </p>
        </Section>

        <Section icon={ExternalLink} title="Something wrong or missing?">
          <p>
            Opportunities change, and organizations update their pages. If a listing is out of date, the
            organization&apos;s own page is always the final word.
          </p>
          {email ? (
            <p>
              Spotted a mistake? Each listing has a &ldquo;Report a problem&rdquo; link, or email{" "}
              <a href={`mailto:${email}`} className={textLink}>
                {email}
              </a>
              .
            </p>
          ) : null}
        </Section>
      </div>

      <div className="mt-12">
        <Link href="/" className={`${button.primary} ${size.md}`}>
          Browse opportunities
        </Link>
      </div>
    </div>
  );
}
