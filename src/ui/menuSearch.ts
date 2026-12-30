/**
 * Search and filter chips for the menu pages: Bag, Craft, Build, Blueprints
 * and Spells.
 *
 * It only ever hides. A page marks what it has already drawn, and the bar
 * narrows that down, so it can never show something the page kept back. An
 * entry matches on its own visible text and accessible name, plus any keywords
 * the page adds through `data-menu-search`. A page gives keywords only to
 * things the player knows. An undiscovered blueprint reads "????", so typing
 * its real name never finds it.
 *
 * Markup a page uses:
 * - `data-menu-search` on each entry, holding extra keywords (or empty).
 * - `data-menu-search-heading` on a section heading. It hides when no entry
 *   after it, up to the next heading, is still showing.
 * - `data-menu-search-help` on help text and spacers, hidden while narrowing.
 */
import { matchesTerms, searchTerms } from './adminSearch';
import { div } from './controls';
import { setAttr } from './domWrites';

export interface MenuFilter {
  readonly id: string;
  readonly label: string;
  /** Whether an entry belongs under this chip. Read at apply time, so "can make" tracks the bag. */
  readonly test: (entry: HTMLElement) => boolean;
}

const HIDDEN_CLASS = 'elaris-menu-filtered';
const ALL: MenuFilter = { id: 'all', label: 'All', test: () => true };

/** Whether the page itself is hiding this entry (locked recipe, empty heading). */
function hiddenByPage(element: HTMLElement): boolean {
  return element.style.display === 'none';
}

/** The words an entry answers to: what it shows, what it is called, and its keywords. */
export function menuSearchText(entry: HTMLElement): string {
  return [entry.textContent ?? '', entry.getAttribute('aria-label') ?? '', entry.dataset.menuSearch ?? ''].join(' ');
}

export class MenuSearchBar {
  readonly element: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private readonly clear: HTMLButtonElement;
  private readonly chips = new Map<string, HTMLButtonElement>();
  private readonly empty: HTMLDivElement;
  private readonly filters: readonly MenuFilter[];
  private filter: MenuFilter = ALL;
  /** Whether the last apply hid anything, so an idle bar costs nothing per frame. */
  private narrowed = false;

  /**
   * @param page   names the bar for tests and screen readers ("Search Bag").
   * @param scope  the element holding the page's entries.
   */
  constructor(page: string, private readonly scope: () => HTMLElement | null, filters: readonly MenuFilter[] = [], placeholder = `Search ${page}`) {
    this.filters = [ALL, ...filters];
    this.element = div({});
    this.element.className = 'elaris-menu-search';
    this.element.dataset.menuSearchBar = page.toLowerCase();
    this.element.setAttribute('role', 'search');
    this.element.setAttribute('aria-label', `Search ${page}`);

    const field = div({});
    field.className = 'elaris-menu-search-field';
    this.input = document.createElement('input');
    this.input.type = 'search';
    this.input.placeholder = placeholder;
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    this.input.enterKeyHint = 'search';
    this.input.setAttribute('aria-label', `Search ${page}`);
    this.input.addEventListener('input', () => this.apply());
    this.input.addEventListener('keydown', event => {
      // Escape clears a typed search first; a second Escape closes the menu.
      if (event.key === 'Escape' && this.input.value) {
        event.preventDefault();
        event.stopPropagation();
        this.reset();
      }
    });
    this.clear = document.createElement('button');
    this.clear.type = 'button';
    this.clear.className = 'elaris-menu-search-clear';
    this.clear.textContent = '×';
    this.clear.setAttribute('aria-label', `Clear the ${page} search`);
    this.clear.addEventListener('click', () => { this.reset(); this.input.focus({ preventScroll: true }); });
    field.append(this.input, this.clear);
    this.element.append(field);

    if (filters.length) {
      const row = div({});
      row.className = 'elaris-menu-search-chips';
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `${page} filters`);
      for (const option of this.filters) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'elaris-menu-chip';
        chip.textContent = option.label;
        chip.dataset.menuFilter = option.id;
        chip.addEventListener('click', () => { this.filter = option; this.apply(); });
        this.chips.set(option.id, chip);
        row.append(chip);
      }
      this.element.append(row);
    }

    this.empty = div({});
    this.empty.className = 'elaris-menu-search-empty';
    this.empty.setAttribute('role', 'status');
    this.paintControls();
  }

  /** The note shown when nothing matches. The page places it after its entries. */
  get emptyNote(): HTMLDivElement { return this.empty; }

  get query(): string { return this.input.value; }

  /** Narrow down programmatically (tests). */
  set(query: string, filterId = 'all'): void {
    this.input.value = query;
    this.filter = this.filters.find(option => option.id === filterId) ?? ALL;
    this.apply();
  }

  reset(): void {
    this.input.value = '';
    this.filter = ALL;
    this.apply();
  }

  /**
   * Hide entries that miss the words or the chip. Pages call this after every
   * redraw; with nothing typed and All chosen it returns at once.
   */
  apply(): void {
    this.paintControls();
    const scope = this.scope();
    if (!scope) return;
    const terms = searchTerms(this.input.value);
    const active = terms.length > 0 || this.filter !== ALL;
    if (!active && !this.narrowed) { this.empty.hidden = true; return; }
    this.narrowed = active;

    const marked = scope.querySelectorAll<HTMLElement>('[data-menu-search],[data-menu-search-heading],[data-menu-search-help]');
    let heading: HTMLElement | null = null;
    let headingHasMatch = false;
    let shown = 0;
    const closeHeading = (): void => {
      if (heading) heading.classList.toggle(HIDDEN_CLASS, active && !headingHasMatch);
    };
    for (const element of marked) {
      if (element.dataset.menuSearchHeading !== undefined) {
        closeHeading();
        heading = element;
        headingHasMatch = false;
        continue;
      }
      if (element.dataset.menuSearchHelp !== undefined) {
        element.classList.toggle(HIDDEN_CLASS, active);
        continue;
      }
      const match = !active || (matchesTerms(menuSearchText(element), terms) && this.filter.test(element));
      element.classList.toggle(HIDDEN_CLASS, !match);
      if (match && !hiddenByPage(element)) { shown += 1; headingHasMatch = true; }
    }
    closeHeading();

    this.empty.hidden = !active || shown > 0;
    if (!this.empty.hidden) {
      const words = this.input.value.trim();
      const chip = this.filter === ALL ? '' : ` under ${this.filter.label}`;
      this.empty.textContent = words ? `Nothing here matches “${words}”${chip}.` : `Nothing here${chip} yet.`;
    }
  }

  private paintControls(): void {
    this.clear.hidden = this.input.value === '';
    for (const [id, chip] of this.chips) setAttr(chip, 'aria-pressed', String(id === this.filter.id));
  }
}
