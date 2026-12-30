import { afterEach, describe, expect, it } from 'vitest';
import { learnBlueprint } from '../../src/simulation/blueprintKnowledge';
import { createInitialState } from '../../src/simulation/state';
import { BlueprintsPanel } from '../../src/ui/blueprintsPanel';
import { InventoryPanel } from '../../src/ui/inventoryPanel';
import { MenuSearchBar } from '../../src/ui/menuSearch';

afterEach(() => {
  document.body.replaceChildren();
});

const noopMenuActions = {
  onEquipTool: () => {}, onRepairTool: () => {}, onDropTool: () => {}, onSplitStack: () => {}, onDropStack: () => {}, onOpened: () => {},
};

const FILTERED = 'elaris-menu-filtered';
const showing = (element: Element): boolean => !element.classList.contains(FILTERED);

function page(): HTMLDivElement {
  const root = document.createElement('div');
  root.innerHTML = `
    <div data-menu-search-help>How crafting works.</div>
    <div data-menu-search-heading>Tools</div>
    <button data-menu-search="tool" data-kind="tool">Wooden Axe</button>
    <button data-menu-search="tool" data-kind="tool" disabled>Stone Pick</button>
    <div data-menu-search-heading>Supplies</div>
    <button data-menu-search="supply" data-kind="supply" aria-label="Craft Taming Snare"></button>
    <button data-menu-search="supply" data-kind="supply" style="display:none">Secret Cloak</button>`;
  document.body.append(root);
  return root;
}

function bar(root: HTMLElement): MenuSearchBar {
  const search = new MenuSearchBar('Craft', () => root, [
    { id: 'supplies', label: 'Supplies', test: (entry) => entry.dataset.kind === 'supply' },
    { id: 'ready', label: 'Can make', test: (entry) => entry instanceof HTMLButtonElement && !entry.disabled },
  ]);
  root.prepend(search.element);
  root.append(search.emptyNote);
  return search;
}

describe('menu search bar', () => {
  it('matches every word in any order, on text, accessible name and keywords', () => {
    const root = page();
    const search = bar(root);
    const [help, tools, axe, pick, supplies, snare] = Array.from(root.querySelectorAll<HTMLElement>('[data-menu-search],[data-menu-search-heading],[data-menu-search-help]'));

    search.set('axe wooden');
    expect([axe!, pick!, snare!].map(showing)).toEqual([true, false, false]);
    // Headings follow their entries, and help steps aside while narrowing.
    expect(showing(tools!)).toBe(true);
    expect(showing(supplies!)).toBe(false);
    expect(showing(help!)).toBe(false);

    search.set('snare');
    expect(showing(snare!)).toBe(true);
    search.set('supply');
    expect(showing(snare!)).toBe(true);
    expect(showing(axe!)).toBe(false);

    search.reset();
    for (const element of [help, tools, axe, pick, supplies, snare]) expect(showing(element!)).toBe(true);
  });

  it('narrows by chip, and the chip reads its test live', () => {
    const root = page();
    const search = bar(root);
    const pick = root.querySelector<HTMLButtonElement>('button[disabled]')!;
    search.set('', 'ready');
    expect(showing(pick)).toBe(false);
    pick.disabled = false;
    search.apply();
    expect(showing(pick)).toBe(true);
    expect(root.querySelector('[data-menu-filter="ready"]')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('says plainly when nothing matches, counting only what the page shows', () => {
    const root = page();
    const search = bar(root);
    // The page hides Secret Cloak itself: a match there still counts as nothing.
    search.set('secret');
    expect(search.emptyNote.hidden).toBe(false);
    expect(search.emptyNote.textContent).toBe('Nothing here matches “secret”.');
    search.set('', 'supplies');
    expect(search.emptyNote.hidden).toBe(true);
    search.set('zzz', 'supplies');
    expect(search.emptyNote.textContent).toBe('Nothing here matches “zzz” under Supplies.');
  });

  it('clears on Escape before the menu sees it', () => {
    const root = page();
    const search = bar(root);
    search.set('axe');
    const input = search.element.querySelector('input')!;
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    input.dispatchEvent(escape);
    expect(search.query).toBe('');
    expect(escape.defaultPrevented).toBe(true);
  });
});

describe('Blueprints search', () => {
  function open() {
    const state = createInitialState(1);
    const menu = new InventoryPanel(document.body, state, noopMenuActions);
    const panel = new BlueprintsPanel(state);
    panel.attachToMenu(menu);
    menu.openTab('blueprints');
    const input = document.querySelector<HTMLInputElement>('[data-menu-search-bar="blueprints"] input')!;
    const type = (text: string) => { input.value = text; input.dispatchEvent(new Event('input')); };
    const chip = (id: string) => document.querySelector<HTMLButtonElement>(`[data-menu-search-bar="blueprints"] [data-menu-filter="${id}"]`)!.click();
    const tile = (label: string) => document.querySelector<HTMLElement>(`[aria-label^="${label},"]`);
    const unknown = () => Array.from(document.querySelectorAll<HTMLElement>('[aria-label="Undiscovered blueprint"]'));
    return { state, menu, panel, type, chip, tile, unknown };
  }

  it('never finds an undiscovered blueprint by its real name, station or group', () => {
    const { state, panel, menu, type, chip, tile, unknown } = open();
    expect(tile('Storage Box (small)')).toBeNull();
    const hidden = unknown();
    expect(hidden.length).toBeGreaterThan(0);

    for (const words of ['storage box', 'build', 'workbench', 'facility', 'iron', 'common']) {
      type(words);
      expect(hidden.filter(showing), words).toEqual([]);
    }
    type('');
    for (const station of ['hand', 'workbench', 'build', 'shop', 'known']) {
      chip(station);
      expect(hidden.filter(showing), station).toEqual([]);
    }
    // They answer only to what they show.
    chip('undiscovered');
    expect(hidden.every(showing)).toBe(true);
    chip('all');
    type('????');
    expect(hidden.every(showing)).toBe(true);

    // Once learned it is found by name.
    learnBlueprint(state, 'field-cache');
    type('storage box');
    panel.refresh();
    expect(showing(tile('Storage Box (small)')!)).toBe(true);

    panel.destroy();
    menu.destroy();
  });
});

describe('Bag search', () => {
  it('narrows the grid by name and kind, and empty slots step aside', () => {
    const state = createInitialState(1);
    state.inventory.wood = 5;
    state.inventory.stone = 3;
    const menu = new InventoryPanel(document.body, state, noopMenuActions);
    menu.openTab('bag');
    const bagBar = document.querySelector('[data-menu-search-bar="bag"]')!;
    const input = bagBar.querySelector('input')!;
    const cells = () => Array.from(document.querySelectorAll<HTMLElement>('.elaris-inventory-grid > *')).filter(showing);

    input.value = 'wood';
    input.dispatchEvent(new Event('input'));
    expect(cells().map((cell) => cell.dataset.resource)).toEqual(['wood']);

    input.value = '';
    input.dispatchEvent(new Event('input'));
    bagBar.querySelector<HTMLButtonElement>('[data-menu-filter="materials"]')!.click();
    const kinds = new Set(cells().map((cell) => cell.dataset.itemKind));
    expect([...kinds]).toEqual(['resource']);
    expect(cells().length).toBeGreaterThanOrEqual(2);

    bagBar.querySelector<HTMLButtonElement>('[data-menu-filter="all"]')!.click();
    expect(document.querySelectorAll('.elaris-inventory-grid > [data-item-kind="empty"]').length)
      .toBe(document.querySelectorAll('.elaris-inventory-grid > [data-item-kind="empty"]:not(.elaris-menu-filtered)').length);
    menu.destroy();
  });
});
