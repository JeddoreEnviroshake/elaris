import { BAG_ITEM_IDS, BAG_ITEM_LABELS, TOOL_DEFINITIONS } from '../config/balance';
import { EQUIPMENT, EQUIPMENT_SLOT_LABELS } from '../content/equipment';
import { isFishId } from '../content/fish';
import { SPELL_MODIFIER_IDS, modifierDefinition } from '../content/spellModifiers';
import { isMasterySpell } from '../content/spellPaths';
import { TOWN_SUPPLY_IDS } from '../content/townSupplies';
import type { AdminUpdateResult } from '../simulation/admin';
import { GIVEABLE_BLUEPRINT_IDS, adminHeld, type AdminGiveMode, type AdminGrant } from '../simulation/adminGive';
import { MAGIC_ABILITIES } from '../simulation/magicStatus';
import type { GameState, ResourceId } from '../simulation/state';
import { matchesTerms, searchTerms } from './adminSearch';
import { BLUEPRINTS } from './blueprintCatalog';
import { div, uiButton } from './controls';
import { createUiIcon, type UiIconName } from './icons';
import { RESOURCE_ART } from './resourceArt';

type GiveCategory = 'materials' | 'supplies' | 'tools' | 'gear' | 'blueprints' | 'spells' | 'modifiers';
type GiveFilter = 'all' | 'favourites' | GiveCategory;

const CATEGORY_LABELS: Readonly<Record<GiveCategory, string>> = {
  materials: 'Materials', supplies: 'Food & supplies', tools: 'Tools', gear: 'Gear',
  blueprints: 'Blueprints', spells: 'Spells', modifiers: 'Modifiers',
};
const CATEGORY_IDS = Object.keys(CATEGORY_LABELS) as GiveCategory[];

export interface GiveEntry {
  key: string;
  label: string;
  category: GiveCategory;
  icon: UiIconName;
  /** Extra words search should find this by. */
  words: string;
  grant: AdminGrant;
}

const SUPPLIES: ReadonlySet<string> = new Set([
  'taming-snare', 'reinforced-snare', 'berry', 'arrow', 'cloth-mask', 'safeguard-charm', 'sealed-satchel', 'vault-key', 'recall-flare',
  ...TOWN_SUPPLY_IDS.filter(id => id !== 'cornerstone'),
]);
const GEAR_ICONS = { head: 'crest', chest: 'character', gloves: 'craft', legs: 'character', boots: 'compass', cloak: 'shelter' } as const;
const pretty = (id: string): string => id.replace(/-/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());

function itemIcon(id: ResourceId): UiIconName {
  if (isFishId(id)) return 'fish';
  if (id.endsWith('-health-potion')) return 'heart';
  if (id.endsWith('-stamina-potion')) return 'stamina';
  if (id.endsWith('-mana-potion')) return 'mana';
  return RESOURCE_ART[id] ?? 'bag';
}

/** Everything Admin can hand over, in the order the grid shows it. */
export const GIVE_ENTRIES: readonly GiveEntry[] = [
  { key: 'coins', label: 'Coins', category: 'materials', icon: 'coin', words: 'gold money currency', grant: { kind: 'coins' } },
  ...BAG_ITEM_IDS.map((id): GiveEntry => ({
    key: `item:${id}`, label: BAG_ITEM_LABELS[id], category: isFishId(id) || SUPPLIES.has(id) ? 'supplies' : 'materials',
    icon: itemIcon(id), words: `${id} ${isFishId(id) ? 'fish food' : 'material item'}`, grant: { kind: 'item', id },
  })),
  ...TOOL_DEFINITIONS.map((tool): GiveEntry => ({
    key: `tool:${tool.definitionId}`, label: tool.displayName, category: 'tools', icon: tool.kind,
    words: `${tool.definitionId} ${tool.tier} tool weapon`, grant: { kind: 'tool', id: tool.definitionId },
  })),
  ...EQUIPMENT.map((piece): GiveEntry => ({
    key: `gear:${piece.id}`, label: piece.name, category: 'gear', icon: GEAR_ICONS[piece.slot],
    words: `${piece.id} ${EQUIPMENT_SLOT_LABELS[piece.slot]} ${piece.quality} ${piece.style} equipment armour armor`,
    grant: { kind: 'gear', id: piece.id },
  })),
  ...GIVEABLE_BLUEPRINT_IDS.map((id): GiveEntry => {
    const recipe = BLUEPRINTS.find(entry => entry.unlockId === id);
    return {
      key: `blueprint:${id}`, label: recipe?.displayName ?? pretty(id), category: 'blueprints', icon: recipe?.icon ?? 'blueprint',
      words: `${id} blueprint recipe`, grant: { kind: 'blueprint', id },
    };
  }),
  // Chain Lightning is retired as a spell: its Chain and Storm live under Modifiers.
  ...MAGIC_ABILITIES.filter(spell => spell.id !== 'chain-lightning').flatMap((spell): GiveEntry[] => [
    {
      key: `spell:${spell.id}`, label: spell.label, category: 'spells', icon: 'staff',
      words: `${spell.id} ${spell.element} spell magic learn`, grant: { kind: 'spell', id: spell.id },
    },
    ...(isMasterySpell(spell.id) ? [{
      key: `spell-level:${spell.id}`, label: `${spell.label} level`, category: 'spells' as const, icon: 'crest' as const,
      words: `${spell.id} ${spell.element} spell magic xp`, grant: { kind: 'spell-level' as const, id: spell.id },
    }] : []),
  ]),
  { key: 'wand', label: 'Random wand', category: 'spells', icon: 'staff', words: 'wand magic loot', grant: { kind: 'wand' } },
  ...SPELL_MODIFIER_IDS.map((id): GiveEntry => ({
    key: `modifier:${id}`, label: modifierDefinition(id).label, category: 'modifiers', icon: 'mana',
    words: `${id} ${modifierDefinition(id).group} spell modifier rune glyph`, grant: { kind: 'modifier', id },
  })),
];
const ENTRY_BY_KEY = new Map(GIVE_ENTRIES.map(entry => [entry.key, entry]));

/** Entries matching a search, best first: names that start with it, names that hold it, then the rest. */
export function searchGiveEntries(query: string, entries: readonly GiveEntry[] = GIVE_ENTRIES): GiveEntry[] {
  const terms = searchTerms(query);
  if (!terms.length) return [...entries];
  const phrase = terms.join(' ');
  const rank = (entry: GiveEntry): number => {
    const label = entry.label.toLowerCase();
    return label.startsWith(phrase) ? 0 : matchesTerms(label, terms) ? 1 : 2;
  };
  return entries
    .filter(entry => matchesTerms(`${entry.label} ${CATEGORY_LABELS[entry.category]} ${entry.words}`, terms))
    .sort((a, b) => rank(a) - rank(b));
}

const AMOUNTS = [1, 10, 100, 1_000] as const;
const FAVOURITES_KEY = 'elaris.adminGive.favourites';
const RECENT_KEY = 'elaris.adminGive.recent';
const MAX_RECENT = 8;

/** Favourites and recents are a convenience on this device; blocked storage only forgets them. */
function readKeys(key: string): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string' && ENTRY_BY_KEY.has(id)) : [];
  } catch { return []; }
}
function writeKeys(key: string, ids: readonly string[]): void {
  try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* Not remembered. */ }
}

function heldText(entry: GiveEntry, held: number): string {
  switch (entry.grant.kind) {
    case 'blueprint': case 'spell': case 'modifier': return held ? 'Known' : 'Not known';
    case 'spell-level': return held ? `Level ${held}` : 'Not known';
    default: return `Have ${held.toLocaleString('en-US')}`;
  }
}

export interface AdminGiveActions {
  apply: (grant: AdminGrant, amount: number, mode: AdminGiveMode) => AdminUpdateResult;
  report: (message: string, ok: boolean) => void;
  /** Carry the typed search over to one of the value editors. */
  searchValues: (view: 'local' | 'global') => void;
}

/** Admin → Give: a searchable grid where one tap changes the running game. */
export class AdminGivePanel {
  /** Amount and category controls, pinned above the scrolling grid. */
  readonly toolbar = div({});
  readonly root = div({});
  private filter: GiveFilter = 'all';
  private amount: number = 1;
  private mode: AdminGiveMode = 'give';
  private query = '';
  private favourites = readKeys(FAVOURITES_KEY);
  private recent = readKeys(RECENT_KEY);
  private readonly chips: { button: HTMLButtonElement; active: () => boolean }[] = [];
  private tiles: (() => void)[] = [];

  constructor(private readonly state: GameState, private readonly actions: AdminGiveActions) {
    this.root.dataset.adminGive = '';
    this.toolbar.className = 'elaris-give-toolbar';
    const amounts = this.chipRow('Amount per tap');
    const categories = this.chipRow('Category');
    for (const [mode, label] of [['give', 'Give'], ['take', 'Take away']] as const) {
      this.chip(amounts, label, () => this.mode === mode, () => { this.mode = mode; this.refreshTiles(); });
    }
    for (const amount of AMOUNTS) {
      this.chip(amounts, `×${amount.toLocaleString('en-US')}`, () => this.amount === amount, () => { this.amount = amount; });
    }
    for (const id of ['all', 'favourites', ...CATEGORY_IDS] as const) {
      const label = id === 'all' ? 'All' : id === 'favourites' ? 'Favourites' : CATEGORY_LABELS[id];
      this.chip(categories, label, () => this.filter === id, () => { this.filter = id; this.render(); });
    }
    this.toolbar.append(amounts, categories);
  }

  setQuery(query: string): void {
    if (query === this.query) return;
    this.query = query;
    this.render();
  }

  /** Rebuild the grid. Giving something only refreshes the tiles, so the one just tapped keeps focus. */
  render(): void {
    this.syncChips();
    this.tiles = [];
    this.root.replaceChildren();
    const { filter } = this;
    const searching = searchTerms(this.query).length > 0;
    const pool = filter === 'all' ? GIVE_ENTRIES
      : filter === 'favourites' ? GIVE_ENTRIES.filter(entry => this.favourites.includes(entry.key))
        : GIVE_ENTRIES.filter(entry => entry.category === filter);
    const shown = searchGiveEntries(this.query, pool);

    if (searching) this.section(`${shown.length} match${shown.length === 1 ? '' : 'es'}`, shown);
    else if (filter === 'all') {
      this.section('Recent', this.recent.map(key => ENTRY_BY_KEY.get(key)!));
      for (const category of CATEGORY_IDS) this.section(CATEGORY_LABELS[category], shown.filter(entry => entry.category === category));
    } else this.section(filter === 'favourites' ? 'Favourites' : CATEGORY_LABELS[filter], shown);

    if (!shown.length) {
      const note = document.createElement('p');
      note.textContent = searching
        ? `Nothing to give matches “${this.query.trim()}”${filter === 'all' ? '.' : ' in this category.'}`
        : 'No favourites yet. Tap the star on anything to keep it here.';
      this.root.append(note);
    }
    if (searching) {
      const more = div({ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' });
      if (filter !== 'all') more.append(uiButton('Search all categories', () => { this.filter = 'all'; this.render(); }));
      more.append(
        uiButton('Search in Character', () => this.actions.searchValues('local')),
        uiButton('Search in Balance', () => this.actions.searchValues('global')),
      );
      this.root.append(more);
    }
  }

  private chipRow(label: string): HTMLDivElement {
    const row = div({});
    row.className = 'elaris-give-chips';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    return row;
  }

  private chip(parent: HTMLElement, label: string, active: () => boolean, choose: () => void): void {
    const button = uiButton(label, () => { choose(); this.syncChips(); });
    button.classList.add('elaris-give-chip');
    this.chips.push({ button, active });
    parent.append(button);
  }

  private syncChips(): void {
    for (const { button, active } of this.chips) button.setAttribute('aria-pressed', String(active()));
  }

  private section(title: string, entries: readonly GiveEntry[]): void {
    if (!entries.length) return;
    const heading = document.createElement('h3');
    heading.className = 'elaris-give-heading';
    heading.textContent = title;
    const grid = div({});
    grid.className = 'elaris-give-grid';
    for (const entry of entries) grid.append(this.tile(entry));
    this.root.append(heading, grid);
  }

  private tile(entry: GiveEntry): HTMLElement {
    const cell = div({});
    cell.className = 'elaris-give-cell';
    cell.dataset.giveEntry = entry.key;
    const button = uiButton('', () => this.use(entry));
    button.classList.add('elaris-give-tile');
    const name = document.createElement('span');
    name.textContent = entry.label;
    const held = document.createElement('small');
    button.append(createUiIcon(entry.icon, 24), name, held);
    const star = uiButton('★', () => {
      this.favourites = this.favourites.includes(entry.key)
        ? this.favourites.filter(key => key !== entry.key) : [...this.favourites, entry.key];
      writeKeys(FAVOURITES_KEY, this.favourites);
      this.refreshTiles();
    });
    star.classList.add('elaris-give-star');
    star.setAttribute('aria-label', `Favourite ${entry.label}`);
    const update = (): void => {
      const count = adminHeld(this.state, entry.grant);
      held.textContent = heldText(entry, count);
      cell.toggleAttribute('data-held', count > 0);
      button.setAttribute('aria-label',
        `${this.mode === 'give' ? 'Give' : 'Take'} ${entry.label}, ${CATEGORY_LABELS[entry.category]}, ${held.textContent}`);
      star.setAttribute('aria-pressed', String(this.favourites.includes(entry.key)));
    };
    update();
    this.tiles.push(update);
    cell.append(button, star);
    return cell;
  }

  private refreshTiles(): void { for (const update of this.tiles) update(); }

  private use(entry: GiveEntry): void {
    const result = this.actions.apply(entry.grant, this.amount, this.mode);
    this.actions.report(`${entry.label}: ${result.message}`, result.ok);
    if (result.ok) {
      // The Recent row catches up on the next render, so the grid never shifts under a second tap.
      this.recent = [entry.key, ...this.recent.filter(key => key !== entry.key)].slice(0, MAX_RECENT);
      writeKeys(RECENT_KEY, this.recent);
    }
    this.refreshTiles();
  }
}
