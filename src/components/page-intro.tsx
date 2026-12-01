/**
 * The heading block at the top of the Saved, Hours and About pages: a short,
 * quiet label, the title in the display face and a short description. The
 * word-by-word entrance is kept for the home page's headline alone.
 */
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
    <section className="pt-8 pb-6 sm:pt-14 sm:pb-10">
      <p className="rise text-sm font-medium text-subtle">{eyebrow}</p>
      <h1 className="font-display rise mt-2 text-[2.25rem] leading-[1.02] text-balance text-ink sm:text-[3.5rem]" style={{ "--i": 1 } as React.CSSProperties}>
        {title}
      </h1>
      {children && (
        <div className="rise mt-3 max-w-2xl text-base text-pretty text-muted sm:mt-4 sm:text-lg" style={{ "--i": 2 } as React.CSSProperties}>
          {children}
        </div>
      )}
    </section>
  );
}
