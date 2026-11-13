/** A dashed panel for "nothing here yet" and "no results": an icon tile, a title, a line of help and actions. */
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
      className={`flex flex-col items-center rounded-card border border-dashed border-line-strong px-6 py-12 text-center sm:py-16 ${className}`}
    >
      <div className="grid size-12 place-items-center rounded-2xl border border-line-strong bg-surface text-muted shadow-card [&>svg]:size-6">
        {icon}
      </div>
      <p className="mt-4 text-lg font-semibold tracking-tight text-ink">{title}</p>
      <div className="mt-1.5 max-w-sm text-sm text-pretty text-muted">{children}</div>
      {actions && (
        <div className="mt-6 flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
          {actions}
        </div>
      )}
    </div>
  );
}
