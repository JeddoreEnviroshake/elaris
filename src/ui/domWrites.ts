/**
 * DOM writes that skip themselves when nothing would change.
 *
 * The HUD refreshes many panels at once, most of them showing the same values
 * as last time. Assigning `textContent` always swaps the text node, and
 * `setAttribute` always records a change, even for an identical value; either
 * one makes the browser recheck style and layout for that part of the page.
 * Across a refresh those no-op writes cost more than everything else. Reading
 * a property or attribute back is cheap and never forces layout.
 */

export function setText(element: Node, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

export function setAttr(element: Element, name: string, value: string): void {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

export function setDisabled(element: HTMLButtonElement | HTMLInputElement, disabled: boolean): void {
  if (element.disabled !== disabled) element.disabled = disabled;
}

export function setTitle(element: HTMLElement, title: string): void {
  if (element.title !== title) element.title = title;
}

/** Last content each element was rebuilt from, so an unchanged rebuild is skipped. */
const builtFrom = new WeakMap<Element, string>();

/**
 * Rebuild an element's children only when `key` (everything they are drawn
 * from) differs from last time.
 */
export function rebuildIfChanged(element: Element, key: string, build: () => Iterable<Node | string>): void {
  if (builtFrom.get(element) === key) return;
  builtFrom.set(element, key);
  element.replaceChildren(...build());
}
