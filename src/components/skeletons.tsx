// Matches EventCard: a compact row on phones, a vertical card from `sm` up.
export function ResultsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-hidden>
      <div className="h-5 w-56 animate-pulse rounded-full bg-surface-muted" />
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex gap-3.5 overflow-hidden rounded-card bg-surface p-3 shadow-card sm:flex-col sm:gap-0 sm:p-0">
            <div className="size-22 shrink-0 animate-pulse rounded-[0.875rem] bg-surface-muted sm:aspect-[3/2] sm:size-auto sm:w-full sm:rounded-none" />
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
    // Mirrors Explorer's layout (search bar, proof line, filter toolbar, categories,
    // results) so nothing jumps when it loads.
    <div aria-hidden>
      <div className="lg:max-w-[46rem]">
        <div className="h-[7.75rem] animate-pulse rounded-[1.375rem] bg-surface md:h-[3.75rem] md:rounded-full" />
        <div className="mt-2 h-5 w-64 animate-pulse rounded-full bg-surface-muted" />
        <div className="mt-1 h-4 w-80 max-w-full animate-pulse rounded-full bg-surface-muted" />
      </div>
      <div className="mt-6 border-y border-line py-3 md:mt-8">
        <div className="mb-3 hidden gap-2 md:flex">
          {[136, 150, 120, 128].map((w) => (
            <div key={w} className="h-9 animate-pulse rounded-full bg-raised" style={{ width: w }} />
          ))}
          <div className="ml-auto h-9 w-36 animate-pulse rounded-full bg-raised" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          {[96, 136, 112, 136, 96, 104].map((w, i) => (
            <div key={i} className="h-9 shrink-0 animate-pulse rounded-full bg-raised" style={{ width: w }} />
          ))}
        </div>
      </div>
      <div className="pt-5 md:pt-6">
        <ResultsSkeleton />
      </div>
    </div>
  );
}
