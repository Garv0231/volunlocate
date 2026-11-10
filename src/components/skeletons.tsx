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
    // Mirrors Explorer's layout (search row, filters, categories, results) so nothing jumps.
    <div aria-hidden>
      <div className="grid gap-x-3 gap-y-8 md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="h-[3.875rem] animate-pulse rounded-2xl bg-surface-muted" />
        <div className="flex gap-2">
          <div className="h-12 flex-1 animate-pulse rounded-xl bg-surface-muted md:h-[3.875rem] md:rounded-2xl" />
          <div className="h-12 w-28 animate-pulse rounded-xl bg-surface-muted md:hidden" />
        </div>
      </div>
      <div className="mt-2 hidden gap-2 md:flex md:flex-wrap lg:grid lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 w-36 animate-pulse rounded-xl bg-surface-muted lg:w-auto" />
        ))}
      </div>
      <div className="mt-3 flex gap-2 overflow-hidden md:mt-4">
        {[112, 136, 96, 104].map((w) => (
          <div key={w} className="h-9 shrink-0 animate-pulse rounded-full bg-surface-muted" style={{ width: w }} />
        ))}
      </div>
      <div className="mt-6 border-t border-line pt-5 md:mt-8 md:pt-6">
        <ResultsSkeleton />
      </div>
    </div>
  );
}
