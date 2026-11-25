// Small navigation rules kept out of components so they can be tested.

interface ClickLike {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

/**
 * Whether a click on the logo should scroll the home page back to the top instead
 * of navigating: only on the home page itself, and only for a plain left click.
 * Cmd/Ctrl/Shift/Alt-clicks and middle clicks keep the browser's own behavior (a
 * new tab or window), and keyboard activation arrives as a plain click.
 */
export function logoScrollsToTop(pathname: string, click: ClickLike): boolean {
  return (
    pathname === "/" &&
    click.button === 0 &&
    !click.defaultPrevented &&
    !click.metaKey &&
    !click.ctrlKey &&
    !click.shiftKey &&
    !click.altKey
  );
}
