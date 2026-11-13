// Shared control styles. These are class strings rather than components, so
// each call site keeps its own element, attributes and ARIA; only the look is
// shared. Blue marks things you can act on.

const BUTTON_BASE =
  "press inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40";

export const button = {
  /** The main action in a view. Dark text on electric blue. */
  primary: `${BUTTON_BASE} bg-brand text-on-brand hover:bg-brand-strong`,
  /** Secondary actions. */
  secondary: `${BUTTON_BASE} border border-line-strong bg-surface text-ink hover:border-line-control hover:bg-surface-hover`,
  /** Low-emphasis actions next to other buttons. */
  ghost: `${BUTTON_BASE} text-muted hover:bg-surface-hover hover:text-ink`,
  /** Confirms something that can't be undone, like deleting an entry. */
  danger: `${BUTTON_BASE} border border-danger/50 bg-danger-soft text-danger hover:border-danger hover:bg-danger/20`,
};

export const size = {
  md: "h-11 px-5",
  sm: "h-9 px-4",
};

/** Inline text actions, like "Clear filters". */
export const textLink =
  "font-medium text-brand-strong underline-offset-4 transition-colors hover:text-ink hover:underline";

/** Toggle chips; pass `selected` from aria-pressed state. */
export function chip(selected: boolean): string {
  return `press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium ${
    selected
      ? "border-brand/60 bg-brand-soft text-brand-strong"
      : "border-line-strong bg-surface text-ink hover:border-line-control hover:bg-surface-hover"
  }`;
}

/** Text inputs and selects. 16px text on phones so iOS doesn't zoom in. */
export const field =
  "w-full rounded-xl border border-line-control bg-surface-muted text-base text-ink transition-colors outline-none placeholder:text-subtle hover:border-subtle focus:border-brand/70 aria-[invalid=true]:border-danger sm:text-sm";
