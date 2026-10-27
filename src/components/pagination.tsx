"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { button } from "@/components/ui";
import { pageNumbers, type Page } from "@/lib/pagination";

export function Pagination<T>({
  page,
  onPageChange,
}: {
  page: Page<T>;
  onPageChange: (page: number) => void;
}) {
  const range = (
    <p className="text-sm text-muted">
      Showing <span className="font-medium text-ink">{page.first}–{page.last}</span> of {page.total}
    </p>
  );
  if (page.pageCount <= 1) return <div className="mt-8 flex justify-center">{range}</div>;

  const navButton = `${button.secondary} h-10 px-4`;

  return (
    <nav aria-label="Results pages" className="mt-8 flex flex-col items-center gap-4">
      {range}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={navButton}
          disabled={page.page === 1}
          onClick={() => onPageChange(page.page - 1)}
        >
          <ChevronLeft aria-hidden className="size-4" />
          Previous
        </button>
        <ul className="hidden items-center gap-1 sm:flex">
          {pageNumbers(page.page, page.pageCount).map((n, i) =>
            n === null ? (
              <li key={`gap-${i}`} aria-hidden className="px-1 text-muted">
                …
              </li>
            ) : (
              <li key={n}>
                <button
                  type="button"
                  aria-label={`Page ${n}`}
                  aria-current={n === page.page ? "page" : undefined}
                  onClick={() => onPageChange(n)}
                  className={`press size-10 rounded-xl text-sm font-semibold tabular-nums ${
                    n === page.page ? "bg-brand text-on-brand" : "text-muted hover:bg-surface-hover hover:text-ink"
                  }`}
                >
                  {n}
                </button>
              </li>
            ),
          )}
        </ul>
        <span className="text-sm text-muted sm:hidden">
          Page {page.page} of {page.pageCount}
        </span>
        <button
          type="button"
          className={navButton}
          disabled={page.page === page.pageCount}
          onClick={() => onPageChange(page.page + 1)}
        >
          Next
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
    </nav>
  );
}
