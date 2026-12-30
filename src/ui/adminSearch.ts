/**
 * Search for the Admin menu. Every word typed has to match, in any order, so
 * "fireball cooldown" finds the Cooldown field inside the Fireball card.
 */

/** Fields, and rows that only make sense whole, carry their label here. */
export const ADMIN_FIELD = 'adminField';
/** Section headings in the value editors. */
export const ADMIN_HEADING = 'adminHeading';
const HIDDEN_CLASS = 'elaris-admin-filtered';

export function searchTerms(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

export function matchesTerms(text: string, terms: readonly string[]): boolean {
  const haystack = text.toLowerCase();
  return terms.every(term => haystack.includes(term));
}

/**
 * Hide every field that does not match, and every card or heading left empty.
 * A match in a heading or card title keeps everything beneath it. Matching
 * cards open; `isOpen` puts them back once the search is cleared. `keep`, when
 * given, is a second test every field must also pass (the changed-only
 * filter); help text then hides, since it is never a change. Returns the
 * number of fields still showing.
 */
export function filterAdminFields(
  root: HTMLElement, query: string, isOpen: (card: HTMLDetailsElement) => boolean, keep?: (field: HTMLElement) => boolean,
): number {
  const terms = searchTerms(query);
  const show = (element: HTMLElement, visible: boolean): void => { element.classList.toggle(HIDDEN_CLASS, !visible); };
  if (!terms.length && !keep) {
    for (const element of root.querySelectorAll<HTMLElement>(`.${HIDDEN_CLASS}`)) show(element, true);
    for (const card of root.querySelectorAll('details')) card.open = isOpen(card);
    return root.querySelectorAll('[data-admin-field]').length;
  }

  let found = 0;
  const visit = (element: HTMLElement, path: string): boolean => {
    const label = element.dataset[ADMIN_FIELD];
    if (label !== undefined) {
      const visible = matchesTerms(`${path} ${label}`, terms) && (!keep || keep(element));
      if (visible) found += 1;
      show(element, visible);
      return visible;
    }
    const card = element instanceof HTMLDetailsElement;
    const inner = card ? `${path} ${element.querySelector('summary')?.textContent ?? ''}` : path;
    let any = false;
    if (element.querySelector('[data-admin-field]')) {
      for (const child of element.children) {
        if (child.tagName !== 'SUMMARY' && child instanceof HTMLElement && visit(child, inner)) any = true;
      }
    } else any = !keep && matchesTerms(inner, terms); // Help text and action cards follow their section.
    show(element, any);
    if (card) element.open = any;
    return any;
  };

  let heading: HTMLElement | null = null;
  let title = '';
  let sectionShown = false;
  for (const child of root.children) {
    if (!(child instanceof HTMLElement)) continue;
    if (child.dataset[ADMIN_HEADING] !== undefined) {
      if (heading) show(heading, sectionShown);
      heading = child;
      title = child.textContent ?? '';
      sectionShown = !keep && matchesTerms(title, terms);
    } else if (visit(child, title)) sectionShown = true;
  }
  if (heading) show(heading, sectionShown);
  return found;
}
