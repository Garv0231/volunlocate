// Matches EventCard: a compact row on phones, a vertical card from `sm` up.
export function ResultsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden>
      <div className="h-5 w-56 animate-pulse rounded-full bg-surface-muted" />
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex gap-3.5 overflow-hidden rounded-card border border-line bg-surface p-3 sm:flex-col sm:gap-0 sm:p-0">
            <div className="size-20 shrink-0 animate-pulse rounded-xl bg-surface-muted sm:aspect-[16/10] sm:size-auto sm:w-full sm:rounded-none" />
            <div className="flex-1 space-y-3 sm:p-5">
              <div className="h-3 w-20 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-5 w-4/5 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-4 w-1/2 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-4 w-2/3 animate-pulse rounded-full bg-surface-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ExplorerSkeleton() {
  return (
    <div className="space-y-10" aria-hidden>
      <div className="h-16 max-w-xl animate-pulse rounded-2xl bg-surface-muted" />
      <div className="h-10 animate-pulse rounded-full bg-surface-muted" />
      <ResultsSkeleton />
    </div>
  );
}
