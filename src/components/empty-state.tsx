/**
 * "Nothing here yet" and "no results": a quiet raised panel with a faint contour
 * texture behind an icon tile, a title, a line of help and actions.
 */
export function EmptyState({
  icon,
  title,
  children,
  actions,
  className = "",
}: {
  icon: React.ReactNode;
  title: string;
  /** One or two short sentences explaining what to do next. */
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative isolate flex flex-col items-center overflow-hidden rounded-card bg-raised px-6 py-12 text-center shadow-[inset_0_0_0_1px_var(--line)] sm:py-16 ${className}`}
    >
      <div aria-hidden className="contours absolute inset-0 -z-10 text-brand/[0.14] [mask-position:30%_40%]" />
      <div className="grid size-14 place-items-center rounded-2xl bg-surface text-muted shadow-card [&>svg]:size-6">
        {icon}
      </div>
      <p className="font-display mt-5 text-xl text-ink">{title}</p>
      <div className="mt-1.5 max-w-sm text-sm text-pretty text-muted">{children}</div>
      {actions && (
        <div className="mt-6 flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
          {actions}
        </div>
      )}
    </div>
  );
}
