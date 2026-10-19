"use client";

import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const COMMIT_DELAY_MS = 250;

// Holds its own text so typing stays responsive; the URL is updated after a
// short pause. Driving the input straight from the URL dropped keystrokes,
// because the URL catches up a moment after each change.
export function KeywordSearch({
  query,
  onCommit,
}: {
  query: string;
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState(query);
  const [committed, setCommitted] = useState(query);
  const [prevQuery, setPrevQuery] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // When the URL changes for another reason (e.g. "Clear filters"), show it.
  // Echoes of our own commits are ignored so newer typing isn't overwritten.
  if (query !== prevQuery) {
    setPrevQuery(query);
    if (query !== committed) setValue(query);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  function handleChange(next: string) {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCommitted(next);
      onCommit(next);
    }, COMMIT_DELAY_MS);
  }

  return (
    <div className="relative col-span-2 sm:w-64">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
      <label htmlFor="keyword" className="sr-only">
        Search by keyword
      </label>
      <input
        id="keyword"
        type="search"
        placeholder="Search by keyword"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        className="h-10 w-full rounded-full border border-line bg-surface pr-4 pl-10 text-base text-ink sm:text-sm outline-none placeholder:text-muted focus:border-brand/50"
      />
    </div>
  );
}
