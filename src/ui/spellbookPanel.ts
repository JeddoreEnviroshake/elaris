import { shownInline } from './shownInline';
import { setTempleRuneIcon } from './templeIcons';
import { div, uiButton } from './controls';
import {
  MAGIC_ABILITIES, MAGIC_LOADOUT_SLOTS, MAGIC_UNLOCK_SOURCE, clearMagicSlot, equipMagic, isMagicUnlocked,
  loadoutLockedReason, magicAbility, magicDescription, type MagicAbility, type MagicElement,
} from '../simulation/magicStatus';
import type { GameState } from '../simulation/state';
import { isMasterySpell, type MasterySpellId } from '../content/spellPaths';
import { SPELL_MAX_LEVEL } from '../content/spellLevels';
import { spellLevel, spellLevelProgress } from '../simulation/spellMastery';
import { XP_SOURCE, spellLevelBonus } from '../presentation/spellLevelText';
import { lightningDamage } from '../simulation/playerArrows';
import { RUNES, RUNES_PER_SLOT, RUNE_IDS, runeFits, runeName, runeSummary, type RuneId } from '../content/runes';
import {
  activeSlotIndex, addRune, knowsRune, removeRune, runeBalance, runeChoices, runeLevel, runeSlotBlockedReason, slotRunes,
} from '../simulation/runes';
import { buildSpellPacket, isPacketSpell, preparePacket, type SpellPacket } from '../simulation/spellPacket';
import { areaSpellDamage, areaSpellDefinition } from '../simulation/spellAreas';
import { MenuSearchBar } from './menuSearch';
import { runeCard, xpBar } from './runesPanel';

const ELEMENT_ORDER: readonly MagicElement[] = ['arcane', 'earth', 'fire', 'water', 'air'];
const ELEMENT_LABELS: Readonly<Record<MagicElement, string>> = {
  arcane: 'Arcane', earth: 'Earth', fire: 'Fire', water: 'Water', air: 'Air',
};
/** Chain Lightning lives on as Bolt with the Ricochet rune, so the book never lists it. */
const LISTED_SPELLS = MAGIC_ABILITIES.filter(ability => ability.id !== 'chain-lightning');

/** What a slot casts now, runes in: cost, recovery and one plain line of what it does. Null for an empty slot. */
export function castSummary(state: GameState, index: number): string | null {
  const spell = state.magicSlots[index]?.spell;
  if (!spell) return null;
  if (!isPacketSpell(spell)) return [magicDescription(state, spell), ...slotRunes(state, index).map(rune => runeSummary(runeBalance(state), rune.id, rune.level))].join(' · ');
  const packet = preparePacket(state, buildSpellPacket(state, spell, definition => areaSpellDamage(state, definition)), undefined, { runes: slotRunes(state, index) });
  return [packet.spendsAllMana ? 'all MP' : `${packet.manaCost} MP`, `ready every ${Math.round(packet.cooldownTicks / 6) / 10} s`,
    ...packetBehaviour(packet)].join(' · ');
}

/** The packet's behaviour in plain words, for the editor's live line. */
function packetBehaviour(packet: SpellPacket): string[] {
  const parts: string[] = [];
  const damage = packet.livingBps !== 10_000 ? packet.livingBps : packet.damageBps;
  if (damage !== 10_000) parts.push(`${Math.round(damage / 100)}% damage`);
  const shots = packet.count + packet.extras.length;
  if (shots > 1) parts.push(packet.shape === 'projectile' ? `${shots} shots` : `${shots} impacts`);
  if (packet.repeat) parts.push(`fires again at ${Math.round(packet.repeat.damageBps / 100)}% damage`);
  if (packet.pierce) parts.push(`passes through ${packet.pierce}`);
  if (packet.bounces) parts.push(`jumps ${packet.bounces}×`);
  if (packet.gravity) parts.push('pulls enemies in');
  const words: Record<string, string> = {
    burn: 'burns', stun: 'stuns', chill: 'chills', root: 'roots', soak: 'soaks', shock: 'shocks', stagger: 'staggers', mark: 'marks', weaken: 'weakens',
    knockback: 'knocks back', pull: 'pulls in', 'heal-caster': 'heals you',
  };
  for (const effect of packet.onHit) parts.push(words[effect.kind] ?? effect.kind);
  return parts;
}

/**
 * The spellbook: four magic slots (keys 6-9), each one spell and up to three
 * runes, then every spell with its level. Tap a slot to change it. Spells
 * cannot change in danger phases or combat; runes change anywhere.
 *
 * It runs twice: as the dialog behind the hotbar's 📖 button, and embedded as
 * Menu → Magic → Spells.
 */
export class SpellbookPanel {
  private readonly root: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly loadout: HTMLDivElement;
  /** The open slot's editor, and rune choices waiting. */
  private readonly editor = div({ display: 'flex', flexDirection: 'column', gap: '6px' });
  /** Rebuilt only when what it shows changes, so a tap never lands on a replaced button. */
  private signature = '';
  /** The slot being edited. */
  private slot = 0;
  /** Whether the rune choices are spread out. */
  private choosing = false;
  /** Search and chips over the menu's Spells page; the standalone dialog has none. */
  private readonly search: MenuSearchBar | null = null;

  constructor(
    parent: HTMLElement,
    private readonly state: GameState,
    private readonly onChanged: (message: string, ok: boolean) => void,
    /** Embedded in the menu's Magic tab rather than a dialog of its own. */
    private readonly embedded = false,
  ) {
    if (embedded) {
      this.root = div({ display: 'flex', flexDirection: 'column', gap: '8px', color: '#e8f0ea', font: '13px system-ui, sans-serif' });
      this.root.dataset.magicTab = '';
      this.loadout = div({ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: '6px' });
      this.loadout.setAttribute('aria-label', 'Spell slots');
      this.status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
      this.status.setAttribute('role', 'status');
      this.list = div({ display: 'flex', flexDirection: 'column', gap: '6px' });
      const is = (key: string, value?: string) => (entry: HTMLElement) =>
        entry.dataset[key] !== undefined && (value === undefined || entry.dataset[key] === value);
      this.search = new MenuSearchBar('Spells', () => this.list, [
        { id: 'learned', label: 'Learned', test: is('spellbookLocked', 'false') },
        { id: 'bar', label: 'In a slot', test: is('spellbookEquipped', 'true') },
      ]);
      this.root.append(this.loadout, this.status, this.editor, this.search.element, this.list, this.search.emptyNote);
      parent.appendChild(this.root);
      return;
    }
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
    this.loadout = div({ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: '6px' });
    this.loadout.setAttribute('aria-label', 'Spell slots');
    this.status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
    this.status.dataset.spellbookStatus = '';
    this.list = div({ display: 'flex', flexDirection: 'column', gap: '6px' });
    const scroll = div({ overflowY: 'auto', minHeight: '0', display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '2px' });
    scroll.append(this.editor, this.list);
    card.append(header, this.loadout, this.status, scroll);
    this.root.appendChild(card);
    parent.appendChild(this.root);
  }

  /** The element the menu mounts as its Magic tab. */
  get element(): HTMLDivElement { return this.root; }

  /** Embedded, it is open whenever its tab is showing. */
  get isOpen(): boolean { return this.embedded ? shownInline(this.root) : this.root.style.display !== 'none'; }

  /** `slot`: the slot to edit first; the one in hand otherwise. */
  open(slot?: number): void {
    this.slot = slot ?? Math.max(0, activeSlotIndex(this.state));
    this.choosing = false;
    if (!this.embedded) this.root.style.display = 'flex';
    this.status.textContent = '';
    this.signature = '';
    this.render();
  }

  close(): void { if (!this.embedded) this.root.style.display = 'none'; }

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
    const signature = JSON.stringify([this.state.unlockedMagic, this.state.magicSlots, activeSlotIndex(this.state), this.slot, this.choosing,
      this.state.runeBook, locked, this.state.spellMastery, this.state.pendingRespawn !== null]);
    if (signature === this.signature) return;
    this.signature = signature;
    this.loadout.replaceChildren(...Array.from({ length: MAGIC_LOADOUT_SLOTS }, (_, index) => this.slotCard(index)));
    this.editor.replaceChildren(...this.choiceLines(), this.slotEditor(locked));
    this.list.replaceChildren();
    for (const element of ELEMENT_ORDER) {
      const spells = LISTED_SPELLS.filter(ability => ability.element === element);
      if (!spells.length) continue;
      const heading = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
      heading.textContent = ELEMENT_LABELS[element];
      heading.dataset.element = element;
      heading.className = 'spell-school';
      heading.dataset.menuSearchHeading = '';
      this.list.appendChild(heading);
      for (const ability of spells) this.list.appendChild(this.row(ability.id));
    }
    if (this.embedded) this.list.append(...this.guideLines());
    this.search?.apply();
  }

  /** One slot: its key, spell and three rune spaces. Tapping it opens it for editing. */
  private slotCard(index: number): HTMLElement {
    const slot = this.state.magicSlots[index] ?? null, runes = slotRunes(this.state, index), open = this.slot === index;
    const card = uiButton('', () => { this.slot = index; this.signature = ''; this.render(); });
    card.dataset.spellbookSlot = String(index);
    card.dataset.slotSpell = slot?.spell ?? '';
    card.setAttribute('aria-pressed', String(open));
    card.setAttribute('aria-label', `Slot ${index + 6}: ${slot ? [magicAbility(slot.spell).label, ...runes.map(rune => runeName(rune.id, rune.level))].join(', ') : 'empty'}`);
    Object.assign(card.style, { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', padding: '6px 2px', minWidth: '0', minHeight: '64px',
      borderRadius: '8px', border: slot ? '1px solid rgba(185,217,255,.55)' : '1px dashed rgba(255,255,255,.3)', outline: open ? '2px solid #ffd24a' : '', fontSize: '11px' });
    const top = div({ display: 'flex', alignItems: 'center', gap: '4px' });
    const key = div({ opacity: '.7' });
    key.textContent = String(index + 6);
    top.append(key);
    if (slot) {
      card.dataset.element = magicAbility(slot.spell).element;
      const icon = document.createElement('span');
      setTempleRuneIcon(icon, slot.spell, false, 18);
      top.append(icon);
    }
    const name = div({ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
    name.textContent = slot ? magicAbility(slot.spell).label : 'Empty';
    const pips = div({ display: 'flex', gap: '3px' });
    for (let space = 0; space < RUNES_PER_SLOT; space++) {
      const rune = runes[space];
      const pip = div({ width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '5px', fontSize: '11px',
        border: rune ? '1px solid rgba(255,224,138,.6)' : '1px dashed rgba(255,255,255,.25)' });
      if (rune) pip.textContent = RUNES[rune.id].icon;
      pips.append(pip);
    }
    card.replaceChildren(top, name, pips);
    return card;
  }

  /** Runes the magic bar has earned and the player has not picked yet. */
  private choiceLines(): HTMLElement[] {
    const choices = runeChoices(this.state);
    if (!choices) return [];
    const box = div({ display: 'flex', flexDirection: 'column', gap: '6px', padding: '8px', borderRadius: '8px', background: 'rgba(201,162,255,.14)' });
    box.dataset.runeChoices = String(choices);
    const head = div({ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontWeight: '700' });
    const label = div({});
    label.textContent = `${choices} rune${choices === 1 ? '' : 's'} to unlock`;
    const toggle = uiButton(this.choosing ? 'Later' : 'Choose', () => { this.choosing = !this.choosing; this.signature = ''; this.render(); });
    toggle.dataset.runeChoose = '';
    toggle.setAttribute('aria-expanded', String(this.choosing));
    head.append(label, toggle);
    box.append(head);
    if (this.choosing) box.append(...RUNE_IDS.filter(id => !knowsRune(this.state, id)).map(id => runeCard(this.state, id, result => this.apply(result))));
    return [box];
  }

  /** The open slot: its spell, its three runes and what the pair casts. */
  private slotEditor(locked: string | null): HTMLElement {
    const index = this.slot, slot = this.state.magicSlots[index] ?? null, runes = slotRunes(this.state, index), N = runeBalance(this.state);
    const box = div({ display: 'flex', flexDirection: 'column', gap: '6px', padding: '8px', borderRadius: '8px', background: 'rgba(0,0,0,.18)' });
    box.dataset.slotEditor = String(index);
    const small = (text: string) => { const line = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' }); line.textContent = text; return line; };
    const title = div({ fontWeight: '700' });
    title.textContent = `Slot ${index + 6} · ${slot ? [magicAbility(slot.spell).label, ...runes.map(rune => runeName(rune.id, rune.level))].join(' + ') : 'empty'}`;
    box.append(title);
    const live = castSummary(this.state, index);
    if (live) {
      const line = small(live);
      line.dataset.spellbookCast = String(index);
      line.style.color = '#b9d9ff';
      box.append(line);
    }
    const earned = LISTED_SPELLS.filter(ability => isMagicUnlocked(this.state, ability.id));
    box.append(small(earned.length ? 'Spell' : 'No spells yet · talk to Lyra to learn Bolt'));
    const spells = div({ display: 'flex', flexWrap: 'wrap', gap: '4px' });
    for (const ability of earned) {
      const current = slot?.spell === ability.id;
      const pick = uiButton(ability.label, () => { if (!current) this.apply(equipMagic(this.state, ability.id, index)); });
      pick.dataset.slotPickSpell = ability.id;
      pick.setAttribute('aria-pressed', String(current));
      if (current) pick.style.outline = '2px solid #b9d9ff';
      pick.disabled = locked !== null && !current;
      spells.append(pick);
    }
    if (slot) {
      const clear = uiButton('Clear slot', () => this.apply(clearMagicSlot(this.state, index)));
      clear.dataset.slotClear = '';
      clear.disabled = locked !== null;
      spells.append(clear);
    }
    box.append(spells);
    if (locked) { const why = small(locked); why.style.color = '#ffd28a'; box.append(why); }
    if (!slot) return box;
    const label = magicAbility(slot.spell).label;
    const fitting = RUNE_IDS.filter(id => runeFits(id, slot.spell));
    if (!fitting.length) { box.append(small(`Runes do nothing for ${label}`)); return box; }
    box.append(small(`Runes · ${runes.length}/${RUNES_PER_SLOT}`));
    const chips = div({ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '4px' });
    for (let space = 0; space < RUNES_PER_SLOT; space++) {
      const rune = runes[space];
      if (!rune) {
        const hole = div({ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '32px', fontSize: '11px', borderRadius: '6px', border: '1px dashed rgba(255,255,255,.3)', opacity: '.7' });
        hole.textContent = 'Blank';
        hole.dataset.slotBlank = String(space);
        chips.append(hole);
        continue;
      }
      const remove = uiButton(`${RUNES[rune.id].icon} ${runeName(rune.id, rune.level)} ✕`, () => this.apply(removeRune(this.state, index, rune.id)));
      remove.dataset.slotRemoveRune = rune.id;
      remove.setAttribute('aria-label', `Take ${RUNES[rune.id].label} out of slot ${index + 6}`);
      remove.title = runeSummary(N, rune.id, rune.level);
      Object.assign(remove.style, { fontSize: '11px', whiteSpace: 'normal', lineHeight: '1.2', padding: '4px' });
      chips.append(remove);
    }
    box.append(chips);
    const inSlot = new Set<RuneId>(runes.map(rune => rune.id));
    const known = fitting.filter(id => knowsRune(this.state, id) && !inSlot.has(id));
    for (const id of known) {
      const blocked = runeSlotBlockedReason(this.state, index, id), level = runeLevel(this.state, id);
      const add = uiButton(`${RUNES[id].icon} ${runeName(id, level)} — ${blocked ?? runeSummary(N, id, level)}`, () => this.apply(addRune(this.state, index, id)));
      add.dataset.slotAddRune = id;
      add.setAttribute('aria-label', `Add ${RUNES[id].label} to slot ${index + 6}`);
      Object.assign(add.style, { textAlign: 'left', whiteSpace: 'normal', fontSize: '11px', lineHeight: '1.3' });
      add.disabled = blocked !== null;
      box.append(add);
    }
    const lockedRunes = fitting.filter(id => !knowsRune(this.state, id));
    if (lockedRunes.length && !runeChoices(this.state)) box.append(small(`Still locked for ${label}: ${lockedRunes.map(id => RUNES[id].label).join(', ')}. Use your spells to unlock runes.`));
    return box;
  }

  /** How magic grows: the reference half of the Magic tab. */
  private guideLines(): HTMLElement[] {
    const heading = (text: string) => {
      const line = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '8px' });
      line.textContent = text;
      line.dataset.menuSearchHeading = '';
      return line;
    };
    // Notes are help and step aside while searching.
    const note = (text: string) => {
      const line = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' });
      line.textContent = text;
      line.dataset.menuSearchHelp = '';
      return line;
    };
    return [heading('How magic grows'),
      note('Each slot holds one spell and up to three runes. The same spell can fill more than one slot, with different runes in each.'),
      note('Using any spell fills the magic bar. Each time it fills, you pick a new rune to unlock. Runes level up from the spells they are in.'),
      note(`Each spell also earns its own XP and climbs from level 1 to ${SPELL_MAX_LEVEL}. Damage spells earn it from damage and defeats, Shield from being raised in combat, and Levitation from time aloft. Burning and practice dummies give none.`),
      note('Runes change anywhere, even in a fight. Spells can only change out of combat.')];
  }

  /** One plain hit at the spell's level, gear and staff in; null where a hit has no fixed size. */
  private hitFigure(id: MasterySpellId): number | null {
    return id === 'lightning' ? lightningDamage(this.state, 'raider')
      : id === 'flame-nova' || id === 'meteor' ? areaSpellDamage(this.state, areaSpellDefinition(this.state, id)) : null;
  }

  /** Level, what it adds, and the XP bar to the next one. */
  private levelLines(id: MasterySpellId): HTMLElement {
    const level = spellLevel(this.state, id), hit = this.hitFigure(id);
    const progress = spellLevelProgress(this.state, id);
    const box = div({ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#b9d9ff' });
    box.dataset.spellbookLevel = String(level);
    const line = div({});
    line.textContent = [`Level ${level}`, spellLevelBonus(this.state, id), hit === null ? null : `hits for ${hit}`].filter(Boolean).join(' · ');
    const note = div({ opacity: '.8' });
    note.textContent = progress ? `${progress.into}/${progress.needed} XP to level ${level + 1} · ${XP_SOURCE[id]}` : 'Mastered · top level';
    box.append(line, xpBar(`${magicAbility(id).label} XP`, progress), note);
    return box;
  }

  private row(id: MagicAbility): HTMLDivElement {
    const ability = MAGIC_ABILITIES.find(entry => entry.id === id)!;
    const earned = isMagicUnlocked(this.state, id);
    const slots = this.state.magicSlots.flatMap((slot, index) => slot?.spell === id ? [index + 6] : []);
    const row = div({
      display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '8px',
      background: 'rgba(255,255,255,.04)', opacity: earned ? '1' : '.6',
    });
    row.dataset.spellbookSpell = id;
    row.dataset.element = ability.element;
    row.dataset.locked = String(!earned);
    row.dataset.equipped = String(slots.length > 0);
    row.dataset.spellbookLocked = String(!earned);
    row.dataset.spellbookEquipped = String(slots.length > 0);
    row.dataset.menuSearch = `spell ${ELEMENT_LABELS[ability.element]}${earned ? '' : ' locked'}${slots.length ? ' slot equipped' : ''}`;
    const icon = document.createElement('span');
    setTempleRuneIcon(icon, id, !earned, 24);
    const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' });
    const name = div({ fontWeight: '700' });
    name.textContent = slots.length ? `${ability.label} · slot ${slots.join(', ')}` : ability.label;
    const detail = div({ fontSize: '11px', opacity: '.8' });
    detail.textContent = earned ? magicDescription(this.state, id) : `Locked · ${MAGIC_UNLOCK_SOURCE[id] ?? 'not yet earned'}`;
    text.append(name, detail);
    if (earned && isMasterySpell(id)) text.append(this.levelLines(id));
    row.append(icon, text);
    return row;
  }
}
