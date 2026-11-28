// Small navigation rules kept out of components so they can be tested.

/**
 * Whether to offer the back-to-top button: once the reader is more than one and a
 * half screens down the page, where scrolling back by hand starts to be a chore.
 */
export function showBackToTop(scrollY: number, viewportHeight: number): boolean {
  return viewportHeight > 0 && scrollY > viewportHeight * 1.5;
}
