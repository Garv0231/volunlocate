import type { Metadata } from "next";
import Link from "next/link";
import { LegalContact, LegalPage, LegalSection } from "@/components/legal-page";
import { textLink } from "@/components/ui";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Terms of use",
  description: `The terms for using ${site.name}, a free directory of volunteer opportunities run by other organizations.`,
  path: "/terms",
});

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated="December 31, 2026"
      intro={`By using ${site.name}, you agree to these terms. If you're under 18, please read them with a parent or guardian.`}
    >
      <LegalSection title="What this site is">
        <p>
          {site.name} is a free directory of volunteer opportunities run by other organizations. We don&apos;t run the
          opportunities, sign you up, or sell anything.
        </p>
        <p>
          Except for partners, we aren&apos;t affiliated with the organizations listed. A listing doesn&apos;t mean that
          an organization endorses {site.name}, or that we have vetted or endorse the organization.
        </p>
        <p>
          A listing marked &quot;Partner&quot; belongs to an organization that has agreed to be named as our partner and
          to tell us when its listing needs a change. Partners don&apos;t run {site.name}, we don&apos;t run their
          programs, and no money is involved.
        </p>
      </LegalSection>

      <LegalSection title="Check before you go">
        <p>
          We take details from each organization&apos;s own website, but they can be wrong, incomplete or out of date.
          Confirm the date, place, age rules, requirements and openings with the organization. If its information
          differs from ours, go by the organization&apos;s.
        </p>
        <p>
          Volunteering can involve physical work, travel and risk. Each organization is responsible for its own
          activities, supervision and safety. Decide with a parent or guardian whether an opportunity is right for you.
        </p>
      </LegalSection>

      <LegalSection title="Volunteer hours">
        <p>
          The hours log is your own record. We don&apos;t verify or certify hours, and we can&apos;t promise that a
          school or program will accept them. The log lives only in your browser, so keep a backup.
        </p>
      </LegalSection>

      <LegalSection title="Names, photos and other content">
        <p>
          Organizations&apos; names, logos and photos belong to them or their licensors. They&apos;re used to identify
          who runs each opportunity, and using this site gives you no rights to them. If you own something shown here
          and want it changed or removed, tell us and we&apos;ll take care of it.
        </p>
      </LegalSection>

      <LegalSection title="Using the site fairly">
        <p>
          Don&apos;t break the law with this site, try to disrupt or get around its security, or pass its listings off
          as your own.
        </p>
      </LegalSection>

      <LegalSection title="No guarantee, and limits on responsibility">
        <p>
          The site is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind. As
          far as the law allows, {site.name} and the people who run it aren&apos;t responsible for losses or injuries
          that come from using the site, relying on a listing, or taking part in an opportunity. Nothing here limits
          rights or responsibility that the law doesn&apos;t allow to be limited.
        </p>
      </LegalSection>

      <LegalSection title="Privacy and changes">
        <p>
          The{" "}
          <Link href="/privacy" className={textLink}>
            privacy page
          </Link>{" "}
          explains what the site collects. We may update these terms, and will change the date at the top when we do.
        </p>
      </LegalSection>

      <LegalContact>For a question about these terms, a listing, or something you own that appears here:</LegalContact>
    </LegalPage>
  );
}
