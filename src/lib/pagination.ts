export interface Page<T> {
  items: T[];
  /** 1-based page number, clamped to the available pages. */
  page: number;
  pageCount: number;
  total: number;
  /** 1-based index of the first and last item shown (0 when empty). */
  first: number;
  last: number;
}

export function paginate<T>(items: T[], page: number, pageSize: number): Page<T> {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const start = (current - 1) * pageSize;
  const slice = items.slice(start, start + pageSize);
  return {
    items: slice,
    page: current,
    pageCount,
    total: items.length,
    first: slice.length ? start + 1 : 0,
    last: start + slice.length,
  };
}

/** Page numbers to show, with null for a gap: [1, null, 4, 5, 6, null, 9]. */
export function pageNumbers(page: number, pageCount: number): (number | null)[] {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount));
  const sorted = [...wanted].sort((a, b) => a - b);
  const result: (number | null)[] = [];
  for (const n of sorted) {
    const prev = result.at(-1);
    if (typeof prev === "number" && n - prev > 1) result.push(n - prev === 2 ? prev + 1 : null);
    result.push(n);
  }
  return result;
}
