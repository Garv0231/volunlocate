import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { textLink } from "@/components/ui";
import { site } from "@/config/site";
import { getEvents } from "@/lib/events";
import { pageMetadata } from "@/lib/metadata";
import { buildTime, directoryGroups } from "@/lib/seo";
import { formatDate } from "@/lib/time";
import type { Opportunity } from "@/lib/types";

// Every listing the site shows, by category, as plain links. The home page's
// results are built in the browser from the visitor's ZIP code and filters, so
// this page is how search engines (and anyone without JavaScript) reach each
// listing. It lists what was current when the site was built, like the sitemap;
// every merge to main rebuilds it.
export const metadata: Metadata = pageMetadata({
  title: "All opportunities",
  description: `Every student volunteer opportunity on ${site.name}, by category: dated events and ongoing roles in ${site.region}.`,
  path: "/opportunities",
});

function when(o: Opportunity): string {
  return o.kind === "event" ? formatDate(new Date(o.startsAt), o.timeZone) : "Ongoing";
}

export default function OpportunitiesPage() {
  const groups = directoryGroups(getEvents(), buildTime());

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <PageIntro eyebrow="Directory" title="All opportunities">
        <p>
          Every listing on {site.name}, by category. To sort them by distance from your ZIP code or filter by
          date and age, use{" "}
          <Link href="/" className={textLink}>
            Explore
          </Link>
          .
        </p>
      </PageIntro>

      <div className="grid gap-x-14 gap-y-10 md:grid-cols-2">
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`cat-${g.id}`} className="border-t border-line pt-6">
            <h2 id={`cat-${g.id}`} className="font-display text-[1.375rem] text-ink">
              {g.label} <span className="text-base text-subtle">({g.items.length})</span>
            </h2>
            <ul className="mt-3 divide-y divide-line">
              {g.items.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/events/${encodeURIComponent(o.id)}`}
                    className="group flex items-start gap-3 py-3 transition-colors"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink group-hover:underline group-hover:underline-offset-4">
                        {o.title}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">
                        {when(o)} · {o.organizer} · {o.city}
                      </span>
                    </span>
                    <ArrowRight aria-hidden className="mt-1 size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
