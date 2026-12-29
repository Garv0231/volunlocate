import type { Metadata } from "next";
import { LegalContact, LegalPage, LegalSection } from "@/components/legal-page";
import { textLink } from "@/components/ui";
import { site } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";

// Describes what the site actually does. Change it with the code: analytics
// (site-analytics.tsx), browser storage (use-favorites.ts, use-hour-log.ts) and
// what goes in the page address (lib/filters.ts).
export const metadata: Metadata = pageMetadata({
  title: "Privacy and cookies",
  description: `What ${site.name} collects, what stays in your browser, and why there's no cookie banner.`,
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy and cookies"
      updated="December 28, 2026"
      intro={`${site.name} has no accounts, no ads and no cookies. This page says what it does collect, and what never leaves your device.`}
    >
      <LegalSection title="What stays on your device">
        <p>
          Opportunities you save, and the volunteer hours, notes and goal you enter, are kept in your browser&apos;s
          local storage. They&apos;re never sent to {site.name}, so we can&apos;t see, recover or delete them. A
          backup you restore is read in your browser and isn&apos;t uploaded.
        </p>
        <p>
          You can remove entries on the Saved and Hours pages, or erase everything by clearing this site&apos;s data
          in your browser. On a shared computer, anyone using the same browser can see them.
        </p>
      </LegalSection>

      <LegalSection title="Your ZIP code, age and searches">
        <p>
          A ZIP code is used to work out distances, and an age, keyword or other filter to choose which listings to
          show. We don&apos;t save them. They do become part of the page&apos;s address, so you can bookmark or share
          a search. When you load an address like that, it reaches our host as part of the request.
        </p>
      </LegalSection>

      <LegalSection title="What we collect when you visit">
        <ul>
          <li>
            <strong>Visit counts.</strong> We use Vercel Web Analytics to see how many people use the site and which
            pages they open. It records the time, the page (with everything after the &ldquo;?&rdquo; removed, so not
            your ZIP code, age or searches), the page that linked here, an approximate location (country, region and
            city), and your browser, operating system and type of device. It counts visitors with a code made from the
            request, which Vercel discards after 24 hours.
          </li>
          <li>
            <strong>Server requests.</strong> The site runs on Vercel. Like any web host, it receives your IP address,
            browser details and the address you asked for, in order to deliver the page and keep the service secure.
          </li>
        </ul>
        <p>
          We don&apos;t sell this information, use it for advertising, or try to work out who you are. Vercel handles
          it under its{" "}
          <a href="https://vercel.com/legal/privacy-notice" className={textLink}>
            privacy notice
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Cookies">
        <p>
          {site.name} sets no cookies, and neither does its visit counter. The only things it stores in your browser
          are the saved list and hours log described above, and only once you use them. That&apos;s why there&apos;s
          no cookie banner.
        </p>
        <p>
          We don&apos;t follow you across other websites, so the site works the same whether or not your browser sends
          a &ldquo;Do Not Track&rdquo; signal.
        </p>
      </LegalSection>

      <LegalSection title="When you leave the site">
        <p>
          Sign-up pages, organizations&apos; websites and map directions belong to someone else, and their own privacy
          policies apply. They can see that you came from {site.name}, but not your ZIP code or search. When you sign
          up, you give your details to the organization, not to us.
        </p>
        <p>
          If you add an opportunity to Google Calendar, its details and any day you picked go to Google. If you
          download the calendar file instead, the day you picked reaches our host as part of the request.
        </p>
      </LegalSection>

      <LegalSection title="Students and children">
        <p>
          The site is made for students, mostly teenagers, and their families. It never asks for a name, email
          address, phone number, school or photo. If you&apos;re under 13, please use it with a parent or guardian.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>If what the site collects changes, this page and the date at the top will change with it.</p>
      </LegalSection>

      <LegalContact>For a question about privacy, or to ask what we hold about you or have it deleted:</LegalContact>
    </LegalPage>
  );
}
