export function ResultsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden>
      <div className="h-5 w-56 animate-pulse rounded-full bg-surface-muted" />
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="aspect-[16/10] animate-pulse bg-surface-muted" />
            <div className="space-y-3 p-5">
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
