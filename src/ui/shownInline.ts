/**
 * Whether an element is showing, judged from inline `display` and `hidden`
 * on it and its ancestors. The menu shows and hides its pages that way, so
 * this answers the same as `getClientRects().length > 0` for menu pages
 * without asking the browser for layout. A layout read in the middle of a
 * HUD refresh forced a full layout of every DOM write before it, which cost
 * the most of any HUD step on phones.
 */
export function shownInline(element: HTMLElement): boolean {
  if (!element.isConnected) return false;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (node.hidden || node.style.display === 'none') return false;
  }
  return true;
}
