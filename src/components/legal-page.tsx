import { PageIntro } from "@/components/page-intro";
import { textLink } from "@/components/ui";
import { reportEmail } from "@/config/site-url";

/** The frame the Privacy and Terms pages share: a plain, single-column document. */
export function LegalPage({ title, updated, intro, children }: { title: string; updated: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <PageIntro eyebrow={`Last updated ${updated}`} title={title}>
        <p>{intro}</p>
      </PageIntro>
      <div className="max-w-prose space-y-10">{children}</div>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-6">
      <h2 className="font-display text-[1.375rem] text-ink">{title}</h2>
      <div className="mt-3 space-y-3 text-[0.9375rem] leading-relaxed text-muted [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

/** How to reach us, shown only when REPORT_EMAIL is set (no address is published by default). */
export function LegalContact({ children }: { children: React.ReactNode }) {
  const email = reportEmail();
  if (!email) return null;
  return (
    <LegalSection title="Contact">
      <p>
        {children} Email{" "}
        <a href={`mailto:${email}`} className={textLink}>
          {email}
        </a>
        .
      </p>
    </LegalSection>
  );
}
