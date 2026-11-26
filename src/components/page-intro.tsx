import { RiseText } from "@/components/rise-text";

/** The heading block at the top of the Saved and Hours pages: a mono eyebrow, the title and a short description. */
export function PageIntro({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="pt-8 pb-6 sm:pt-12 sm:pb-8">
      <p className="label-mono rise text-brand-strong">{eyebrow}</p>
      <h1 className="mt-3 text-[2rem] leading-[1.08] font-bold tracking-[-0.03em] text-balance text-ink sm:text-5xl">
        <RiseText text={title} />
      </h1>
      {children && (
        <div className="rise mt-3 max-w-2xl text-base text-pretty text-muted sm:mt-4 sm:text-lg" style={{ "--i": 4 } as React.CSSProperties}>
          {children}
        </div>
      )}
    </section>
  );
}
