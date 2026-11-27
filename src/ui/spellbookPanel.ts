import { setTempleRuneIcon } from './templeIcons';
import { div, uiButton } from './controls';
import {
  MAGIC_ABILITIES, MAGIC_LOADOUT_SLOTS, MAGIC_UNLOCK_SOURCE, equipMagic, equippedMagic, isMagicUnlocked,
  loadoutLockedReason, magicDescription, unequipMagic, type MagicAbility, type MagicElement,
} from '../simulation/magicStatus';
import type { GameState } from '../simulation/state';

const ELEMENT_ORDER: readonly MagicElement[] = ['arcane', 'earth', 'fire', 'water', 'air'];
const ELEMENT_LABELS: Readonly<Record<MagicElement, string>> = {
  arcane: 'Arcane', earth: 'Earth', fire: 'Fire', water: 'Water', air: 'Air',
};

/**
 * The spellbook: every spell, grouped by element. Earned spells can be put on
 * or taken off the four-slot rune bar; locked ones say where they are earned.
 * Changes go through simulation/magicStatus, which refuses them in danger
 * phases and combat.
 */
export class SpellbookPanel {
  private readonly root: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly loadout: HTMLDivElement;
  /** Rebuilt only when what it shows changes, so a tap never lands on a replaced button. */
  private signature = '';

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly onChanged: (message: string, ok: boolean) => void,
  ) {
    this.root = div({
      position: 'absolute', inset: '0', display: 'none', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(4,10,8,.55)', zIndex: '40', pointerEvents: 'auto',
    });
    this.root.dataset.spellbook = '';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', 'Spellbook');
    this.root.addEventListener('pointerdown', event => { event.stopPropagation(); if (event.target === this.root) this.close(); });
    const card = div({
      width: 'min(440px, calc(100vw - 32px))', maxHeight: 'min(560px, calc(100vh - 48px))', display: 'flex', flexDirection: 'column',
      gap: '8px', padding: '12px', borderRadius: '12px', color: '#e8f0ea', font: '13px system-ui, sans-serif', boxSizing: 'border-box',
    });
    card.className = 'elaris-panel';
    const header = div({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' });
    const title = div({ fontSize: '16px', fontWeight: '700' });
    title.textContent = 'Spellbook';
    const close = uiButton('Close', () => this.close());
    close.dataset.spellbookClose = '';
    header.append(title, close);
    this.loadout = div({ display: 'flex', gap: '6px' });
    this.loadout.setAttribute('aria-label', 'Rune bar');
    this.status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
    this.status.dataset.spellbookStatus = '';
    this.list = div({ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '2px' });
    card.append(header, this.loadout, this.status, this.list);
    this.root.appendChild(card);
    parent.appendChild(this.root);
  }

  get isOpen(): boolean { return this.root.style.display !== 'none'; }

  open(): void {
    this.root.style.display = 'flex';
    this.status.textContent = '';
    this.signature = '';
    this.render();
  }

  close(): void { this.root.style.display = 'none'; }

  toggle(): void { if (this.isOpen) this.close(); else this.open(); }

  destroy(): void { this.root.remove(); }

  private apply(result: { ok: boolean; message: string }): void {
    this.status.textContent = result.message;
    this.status.style.color = result.ok ? '#cfe9d4' : '#ff9d8a';
    this.signature = '';
    this.onChanged(result.message, result.ok);
    this.render();
  }

  render(): void {
    if (!this.isOpen) return;
    const locked = loadoutLockedReason(this.state);
    const signature = JSON.stringify([this.state.unlockedMagic, equippedMagic(this.state), locked]);
    if (signature === this.signature) return;
    this.signature = signature;
    if (locked && !this.status.textContent) { this.status.textContent = locked; this.status.style.color = '#ffd28a'; }
    const bar = equippedMagic(this.state);
    this.loadout.replaceChildren();
    for (let slot = 0; slot < MAGIC_LOADOUT_SLOTS; slot += 1) {
      const id = bar[slot];
      const cell = div({
        flex: '1', minHeight: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px',
        borderRadius: '8px', border: '1px dashed rgba(255,255,255,.25)', fontSize: '11px',
      });
      cell.dataset.spellbookSlot = String(slot);
      if (id) {
        const ability = MAGIC_ABILITIES.find(entry => entry.id === id)!;
        const icon = document.createElement('span');
        setTempleRuneIcon(icon, id, false, 18);
        const label = document.createElement('span');
        label.textContent = ability.label;
        cell.append(icon, label);
        cell.style.border = '1px solid rgba(185,217,255,.55)';
      } else cell.textContent = `Slot ${slot + 6}`;
      this.loadout.appendChild(cell);
    }
    this.list.replaceChildren();
    for (const element of ELEMENT_ORDER) {
      const spells = MAGIC_ABILITIES.filter(ability => ability.element === element);
      if (!spells.length) continue;
      const heading = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
      heading.textContent = ELEMENT_LABELS[element];
      this.list.appendChild(heading);
      for (const ability of spells) this.list.appendChild(this.row(ability.id, bar, locked));
    }
  }

  private row(id: MagicAbility, bar: readonly MagicAbility[], locked: string | null): HTMLDivElement {
    const ability = MAGIC_ABILITIES.find(entry => entry.id === id)!;
    const earned = isMagicUnlocked(this.state, id);
    const slot = bar.indexOf(id);
    const row = div({
      display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '8px',
      background: 'rgba(255,255,255,.04)', opacity: earned ? '1' : '.6',
    });
    row.dataset.spellbookSpell = id;
    row.dataset.locked = String(!earned);
    row.dataset.equipped = String(slot >= 0);
    const icon = document.createElement('span');
    setTempleRuneIcon(icon, id, !earned, 24);
    const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' });
    const name = div({ fontWeight: '700' });
    name.textContent = slot >= 0 ? `${ability.label} · slot ${slot + 6}` : ability.label;
    const detail = div({ fontSize: '11px', opacity: '.8' });
    detail.textContent = earned ? magicDescription(this.state, id) : `Locked · ${MAGIC_UNLOCK_SOURCE[id] ?? 'not yet earned'}`;
    text.append(name, detail);
    row.append(icon, text);
    if (earned) {
      const button = slot >= 0
        ? uiButton('Remove', () => this.apply(unequipMagic(this.state, id)))
        : uiButton('Add', () => this.apply(equipMagic(this.state, id)));
      button.dataset.spellbookAction = slot >= 0 ? 'remove' : 'add';
      button.setAttribute('aria-label', `${slot >= 0 ? 'Remove' : 'Add'} ${ability.label} ${slot >= 0 ? 'from' : 'to'} the rune bar`);
      const full = slot < 0 && bar.length >= MAGIC_LOADOUT_SLOTS;
      button.disabled = locked !== null || full;
      if (full) button.title = 'The rune bar is full · remove a spell first';
      else if (locked) button.title = locked;
      row.appendChild(button);
    }
    return row;
  }
}
