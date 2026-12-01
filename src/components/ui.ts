// Shared control styles: the design system's button hierarchy, links, chips and
// fields. These are class strings rather than components, so each call site keeps
// its own element, attributes and ARIA; only the look is shared.
//
// Button hierarchy, strongest first. Use one primary per view.
// - primary: solid electric blue. The main action, and a confirmed sign-up.
// - outline: blue outline on a clear background. An important action that isn't
//   confirmed or isn't the main one, such as a sign-up whose openings we couldn't
//   confirm. It never gets the solid treatment.
// - secondary: neutral slate. Supporting actions, like Save or Set a goal.
// - ghost: text only, for low-emphasis actions beside others.
// - danger: confirms something that can't be undone.

const BUTTON_BASE =
  "press inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold select-none disabled:cursor-not-allowed disabled:opacity-40";

export const button = {
  /** The main action in a view: solid electric blue with near-black text (5.9:1). */
  primary: `${BUTTON_BASE} bg-brand text-on-brand shadow-[inset_0_1px_0_rgb(255_255_255/0.22)] hover:bg-brand-hover hover:shadow-brand`,
  /** Important but not primary or not confirmed: blue outline, clear background. */
  outline: `${BUTTON_BASE} border border-brand/60 bg-transparent text-brand-strong hover:border-brand hover:bg-brand-soft`,
  /** Supporting actions: a neutral slate fill (one step above cards), no border. */
  secondary: `${BUTTON_BASE} bg-surface-hover text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] hover:bg-[#283143]`,
  /** Low-emphasis actions next to other buttons. */
  ghost: `${BUTTON_BASE} text-muted hover:bg-surface-hover hover:text-ink`,
  /** Confirms something that can't be undone, like deleting an entry. */
  danger: `${BUTTON_BASE} border border-danger/50 bg-danger-soft text-danger hover:border-danger hover:bg-danger/20`,
};

export const size = {
  lg: "h-12 px-5",
  md: "h-11 px-5",
  sm: "h-9 px-4",
};

/** Inline text actions, like "Clear filters". */
export const textLink =
  "font-medium text-brand-strong underline-offset-4 transition-colors hover:text-ink hover:underline";

/** Toggle chips; pass `selected` from aria-pressed state. Unselected chips are raised pills on the page. */
export function chip(selected: boolean): string {
  // relative: screen-reader-only text inside a chip stays inside it (and inside a
  // scrolling chip row) instead of widening the page.
  return `press relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${
    selected
      ? "border-brand/60 bg-brand-soft text-brand-strong"
      : "border-line-strong bg-raised text-ink hover:border-line-control hover:bg-surface"
  }`;
}

/** Filter menus in the toolbar: a pill that matches the chips. Pass whether it's set. */
export function pill(active: boolean): string {
  return `h-9 cursor-pointer appearance-none rounded-full border text-sm font-medium transition-colors disabled:cursor-not-allowed ${
    active
      ? "border-brand/60 bg-brand-soft text-brand-strong"
      : "border-line-strong bg-raised text-ink hover:border-line-control hover:bg-surface"
  }`;
}

/** Text inputs and selects: recessed wells. 16px text on phones so iOS doesn't zoom in. */
export const field =
  "w-full rounded-xl border border-line-control bg-surface-muted text-base text-ink transition-colors outline-none placeholder:text-subtle hover:border-line-control-hover focus:border-brand/80 aria-[invalid=true]:border-danger sm:text-sm";
