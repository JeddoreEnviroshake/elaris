import { div, uiButton } from './controls';
import {
  COMBO_SPELLS, MASTERWORKS, MASTERWORK_IDS, comboName, createDefaultMasterworkBalance, masterworkFor, masterworkSummary, parseCombo,
  type ComboSpell, type MasterworkId,
} from '../content/masterworks';
import { modifierDefinition, type SpellModifierId } from '../content/spellModifiers';
import { knowsMasterwork } from '../simulation/grimoire';
import { magicAbility } from '../simulation/magicStatus';
import { slotCombo, slotComboBlockedReason, slottedModifiers } from '../simulation/spellModifierSlots';
import type { GameState } from '../simulation/state';

type SpellFilter = ComboSpell | 'all';
type SortOrder = 'casts' | 'best';
/** Pages shown before "Show all": a full book is 300, and building them all costs a visible hitch on a phone. */
const FIRST_PAGES = 40;

/**
 * The Grimoire tab (spell-modifiers-plan.md, Phase 6): the twelve Masterworks,
 * found or hinted at, then every combo the player has cast with its count and
 * best hit. "Use" puts a combo straight into its spell.
 */
export class GrimoirePanel {
  private readonly root: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly works: HTMLDivElement;
  private readonly controls: HTMLDivElement;
  private readonly pages: HTMLDivElement;
  private filter: SpellFilter = 'all';
  private sort: SortOrder = 'casts';
  private showAll = false;

  constructor(private readonly state: GameState, private readonly onChanged: (message: string, ok: boolean) => void) {
    this.root = div({ display: 'flex', flexDirection: 'column', gap: '8px', color: '#e8f0ea', font: '13px system-ui, sans-serif' });
    this.root.dataset.grimoire = '';
    this.status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
    this.status.setAttribute('role', 'status');
    this.works = div({ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(230px,100%),1fr))', gap: '6px' });
    this.controls = div({ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center' });
    this.pages = div({ display: 'flex', flexDirection: 'column', gap: '4px' });
    this.root.append(this.status, this.works, this.controls, this.pages);
  }

  get element(): HTMLDivElement { return this.root; }

  /** The menu calls this each time the tab opens; nothing here changes while it is being read. */
  open(): void {
    this.status.textContent = '';
    this.showAll = false;
    this.render();
  }

  destroy(): void { this.root.remove(); }

  private render(): void {
    this.renderMasterworks();
    this.renderControls();
    this.renderPages();
  }

  private renderMasterworks(): void {
    const heading = this.heading(`Masterworks · ${this.state.grimoire.masterworks.length}/${MASTERWORK_IDS.length} found`);
    const note = div({ fontSize: '11px', opacity: '.85', gridColumn: '1 / -1' });
    note.textContent = 'Some combos do more than their modifiers add up to. Cast one to find it. Extra modifiers never spoil it.';
    heading.style.gridColumn = '1 / -1';
    this.works.replaceChildren(heading, note, ...MASTERWORK_IDS.map(id => this.masterworkCard(id)));
  }

  private masterworkCard(id: MasterworkId): HTMLElement {
    const work = MASTERWORKS[id], found = knowsMasterwork(this.state, id);
    const card = div({ padding: '8px', borderRadius: '8px', background: 'rgba(255,255,255,.04)', borderLeft: `3px solid ${found ? hex(work.color) : 'rgba(255,255,255,.2)'}`,
      display: 'flex', flexDirection: 'column', gap: '3px' });
    card.dataset.masterwork = id;
    card.dataset.found = String(found);
    const name = div({ fontWeight: '700' });
    name.textContent = found ? work.label : '???';
    const line = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' });
    line.textContent = found ? `${magicAbility(work.spell).label} + ${labels(work.modifiers)}` : work.hint;
    card.append(name, line);
    if (found) {
      const bonus = div({ fontSize: '11px', color: '#b9d9ff' });
      bonus.textContent = masterworkSummary(this.state.gameBalance.masterworks ?? createDefaultMasterworkBalance(), id);
      const use = this.useButton(work.spell, work.modifiers, work.label);
      use.style.alignSelf = 'flex-start';
      card.append(bonus, use);
    }
    return card;
  }

  private renderControls(): void {
    const chip = (label: string, pressed: boolean, data: string, pick: () => void) => {
      const button = uiButton(label, () => { pick(); this.showAll = false; this.renderControls(); this.renderPages(); });
      button.dataset.grimoireControl = data;
      button.setAttribute('aria-pressed', String(pressed));
      Object.assign(button.style, { fontSize: '11px', padding: '4px 8px', outline: pressed ? '2px solid #b9d9ff' : '' });
      return button;
    };
    const total = Object.keys(this.state.grimoire.combos).length;
    const heading = this.heading(`Combos you have cast · ${total}`);
    heading.style.flex = '1 1 100%';
    this.controls.replaceChildren(heading,
      chip('All', this.filter === 'all', 'all', () => { this.filter = 'all'; }),
      ...COMBO_SPELLS.map(spell => chip(magicAbility(spell).label, this.filter === spell, spell, () => { this.filter = spell; })),
      chip('Most cast', this.sort === 'casts', 'casts', () => { this.sort = 'casts'; }),
      chip('Best hit', this.sort === 'best', 'best', () => { this.sort = 'best'; }));
  }

  private renderPages(): void {
    const by = this.sort === 'casts' ? 0 : 1;
    const rows = Object.entries(this.state.grimoire.combos)
      .flatMap(([key, page]) => { const combo = parseCombo(key); return combo && (this.filter === 'all' || combo.spell === this.filter) ? [{ key, page, combo }] : []; })
      .sort((a, b) => b.page[by] - a.page[by] || (a.key < b.key ? -1 : 1));
    if (!rows.length) {
      const empty = div({ fontSize: '12px', opacity: '.8' });
      empty.textContent = 'Nothing here yet. Cast a spell and its combo is written down, with your best hit.';
      this.pages.replaceChildren(empty);
      return;
    }
    const shown = this.showAll ? rows : rows.slice(0, FIRST_PAGES);
    this.pages.replaceChildren(...shown.map(({ key, page, combo }) => this.page(key, page, combo)));
    if (shown.length < rows.length) {
      const more = uiButton(`Show all ${rows.length}`, () => { this.showAll = true; this.renderPages(); });
      more.dataset.grimoireMore = '';
      this.pages.append(more);
    }
  }

  private page(key: string, [casts, best]: readonly [number, number], { spell, modifiers }: { spell: ComboSpell; modifiers: SpellModifierId[] }): HTMLElement {
    const row = div({ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '8px', background: 'rgba(255,255,255,.04)' });
    row.dataset.grimoireCombo = key;
    const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' });
    // A Masterwork is found by casting it, so one in the book is never a secret.
    const masterwork = masterworkFor(spell, modifiers), known = masterwork !== null && knowsMasterwork(this.state, masterwork);
    const label = comboName(spell, modifiers, known);
    const name = div({ fontWeight: '700' });
    name.textContent = label;
    if (known) name.style.color = hex(MASTERWORKS[masterwork].color);
    const detail = div({ fontSize: '11px', opacity: '.85' });
    detail.textContent = `${magicAbility(spell).label}${modifiers.length ? ` + ${labels(modifiers)}` : ' alone'} · cast ${casts}× · best hit ${best || 'none yet'}`;
    text.append(name, detail);
    row.append(text, this.useButton(spell, modifiers, label));
    return row;
  }

  private useButton(spell: ComboSpell, modifiers: readonly SpellModifierId[], label: string): HTMLButtonElement {
    const now = slottedModifiers(this.state, spell);
    const inUse = now.length === modifiers.length && modifiers.every(id => now.includes(id));
    const blocked = inUse ? null : slotComboBlockedReason(this.state, spell, modifiers);
    const use = uiButton(inUse ? 'In use' : 'Use', () => {
      const result = slotCombo(this.state, spell, modifiers);
      this.status.textContent = result.message;
      this.status.style.color = result.ok ? '#cfe9d4' : '#ff9d8a';
      this.onChanged(result.message, result.ok);
      this.render();
    });
    use.dataset.grimoireUse = '';
    use.setAttribute('aria-label', inUse ? `${label} is in use` : `Use ${label}`);
    use.disabled = inUse || blocked !== null;
    if (blocked) use.title = blocked;
    Object.assign(use.style, { alignSelf: 'center', fontSize: '11px' });
    return use;
  }

  private heading(text: string): HTMLDivElement {
    const line = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
    line.textContent = text;
    return line;
  }
}

const labels = (modifiers: readonly SpellModifierId[]): string => modifiers.map(id => modifierDefinition(id).label).join(', ');
const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
