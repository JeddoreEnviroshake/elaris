import { shownInline } from './shownInline';
import { setTempleRuneIcon } from './templeIcons';
import { div, uiButton } from './controls';
import {
  MAGIC_ABILITIES, MAGIC_LOADOUT_SLOTS, MAGIC_UNLOCK_SOURCE, equipMagic, equippedMagic, isMagicUnlocked,
  loadoutLockedReason, magicDescription, unequipMagic, type MagicAbility, type MagicElement,
} from '../simulation/magicStatus';
import type { GameState } from '../simulation/state';
import { isMasterySpell, type MasterySpellId } from '../content/spellPaths';
import { SPELL_MAX_LEVEL, SPELL_SLOT_LEVELS, levelForSlot } from '../content/spellLevels';
import { glyphBalance, spellLevel, spellLevelProgress, spellMastery } from '../simulation/spellMastery';
import { XP_SOURCE, nextSlotText, spellLevelBonus } from '../presentation/spellLevelText';
import { lightningDamage } from '../simulation/playerArrows';
import {
  ECHO_FITS, GLYPHS, echoSummary, glyphSummary, isGlyphId, SIGNATURE_TINTS, SIGNATURE_TINT_IDS, SPELL_NAME_MAX, type SignatureTintId,
} from '../content/glyphs';
import { setSpellName, setSpellTint, signatureTintUnlocked } from '../simulation/spellGlyphs';
import {
  SPELL_MODIFIER_IDS, createDefaultModifierBalance, modifierDefinition, modifierSummary as coreModifierSummary, type SpellModifierId,
} from '../content/spellModifiers';
import {
  knowsModifier, modifierSlots, modifiersFor, slotModifier, slotModifierBlockedReason, slottedModifiers, unslotModifier,
} from '../simulation/spellModifierSlots';
import { MASTERWORKS, masterworkFor } from '../content/masterworks';
import { MAX_WANDS } from '../content/wands';
import { knowsMasterwork } from '../simulation/grimoire';
import { breakWand, drawWand, putAwayWand, wandName } from '../simulation/wands';
import { buildSpellPacket, comboModifiers, preparePacket, type PacketSpell, type SpellPacket } from '../simulation/spellPacket';
import { areaSpellDamage, areaSpellDefinition } from '../simulation/spellAreas';
import { SPELL_REACTIONS, SPELL_REACTION_IDS } from '../content/spellReactions';
import { MenuSearchBar } from './menuSearch';

/** What a colour's echo does for one spell, or that it does nothing there. */
function echoText(state: GameState, tint: SignatureTintId, spell: MasterySpellId): string {
  const definition = SIGNATURE_TINTS[tint];
  return ECHO_FITS[definition.echo].includes(spell) ? echoSummary(glyphBalance(state), definition.echo) : `${definition.label} · its echo of ${GLYPHS[definition.echo].label} does nothing for this spell`;
}

const ELEMENT_ORDER: readonly MagicElement[] = ['arcane', 'earth', 'fire', 'water', 'air'];
const ELEMENT_LABELS: Readonly<Record<MagicElement, string>> = {
  arcane: 'Arcane', earth: 'Earth', fire: 'Fire', water: 'Water', air: 'Air',
};
/** Chain Lightning lives on as Bolt with Chain and Storm (spell-modifiers-plan.md), so the book never lists it. */
const LISTED_SPELLS = MAGIC_ABILITIES.filter(ability => ability.id !== 'chain-lightning');
const PACKET_SPELLS: ReadonlySet<string> = new Set(['lightning', 'fireball', 'flame-nova', 'meteor']);

const modifierNumbers = (state: GameState) => state.gameBalance.modifiers ?? createDefaultModifierBalance();
/** What a modifier does, with its live numbers (Admin → Global Values). */
function modifierSummary(state: GameState, id: SpellModifierId): string {
  return isGlyphId(id) ? glyphSummary(glyphBalance(state), id) : coreModifierSummary(modifierNumbers(state), id);
}

/**
 * The spell as it casts now, with its modifiers: cost, recovery and one plain
 * line of what it does. `wand`: a wand's modifiers. A
 * Masterwork not found yet stays out of the numbers, so it is still a secret.
 */
export function castSummary(state: GameState, spell: MasterySpellId, wand?: readonly SpellModifierId[]): string | null {
  if (!PACKET_SPELLS.has(spell)) return null;
  const core = buildSpellPacket(state, spell as PacketSpell, definition => areaSpellDamage(state, definition));
  const found = masterworkFor(spell, wand ?? comboModifiers(state, spell as PacketSpell));
  const packet = preparePacket(state, core, undefined, { ...(wand ? { modifiers: wand } : {}), hideMasterwork: found !== null && !knowsMasterwork(state, found) });
  const mana = packet.spendsAllMana ? 'all MP' : `${packet.manaCost} MP`;
  const parts = [mana, `ready every ${Math.round(packet.cooldownTicks / 6) / 10} s`, ...packetBehaviour(packet)];
  if (packet.masterwork) parts.unshift(MASTERWORKS[packet.masterwork].label);
  return parts.join(' · ');
}

/** The packet's behaviour in plain words, for the editor's live line. */
function packetBehaviour(packet: SpellPacket): string[] {
  const parts: string[] = [];
  if (packet.damageBps !== 10_000) parts.push(`${Math.round(packet.damageBps / 100)}% damage`);
  if (packet.count > 1) parts.push(packet.shape === 'projectile' ? `${packet.count} at once` : `${packet.count} impacts`);
  if (packet.pierce) parts.push(`passes through ${packet.pierce}`);
  if (packet.bounces) parts.push(`ricochets ${packet.bounces}×`);
  if (packet.chain) parts.push(`jumps ${packet.chain.hops}×`);
  if (packet.arc) parts.push('arcs to a neighbour');
  const words: Record<string, string> = {
    burn: 'burns', stun: 'stuns', chill: 'chills', root: 'roots', soak: 'soaks', shock: 'shocks', stagger: 'staggers', mark: 'marks', weaken: 'weakens',
    knockback: 'knocks back', pull: 'pulls in', 'heal-caster': 'heals you',
  };
  for (const effect of packet.onHit) parts.push(words[effect.kind] ?? effect.kind);
  if (packet.burst) parts.push('explodes');
  if (packet.cluster) parts.push(`scatters ${packet.cluster.count}`);
  if (packet.mine) parts.push('laid as a trap');
  if (packet.echo) parts.push('echoes');
  if (packet.carry?.spell) parts.push(`carries ${MAGIC_ABILITIES.find(entry => entry.id === packet.carry!.spell)?.label ?? packet.carry.spell}`);
  else if (packet.carry) parts.push('carries nothing · put another damage spell on the rune bar');
  if (packet.linger) parts.push('leaves a burning patch'.replace('burning', packet.element === 'frost' ? 'freezing' : packet.element === 'storm' ? 'crackling' : 'burning'));
  return parts;
}

/**
 * The spellbook: every spell, grouped by element. Earned spells can be put on
 * or taken off the four-slot rune bar (refused in danger phases and combat);
 * locked ones say where they are earned. Each earned spell opens an editor
 * for its modifiers, colour and name. Modifiers change anywhere, mid-fight
 * included (spell-modifiers-plan.md).
 *
 * It runs twice: as the dialog behind the rune bar's 📖 button, and embedded
 * as the menu's Magic tab, where it also lists every modifier and how magic grows.
 */
export class SpellbookPanel {
  private readonly root: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly loadout: HTMLDivElement;
  /** Rebuilt only when what it shows changes, so a tap never lands on a replaced button. */
  private signature = '';
  /** The spell whose modifiers and signature are open for editing. */
  private customising: MagicAbility | null = null;
  /** A name being typed, kept across a rebuild. */
  private nameDraft: string | null = null;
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
      this.loadout = div({ display: 'flex', gap: '6px' });
      this.loadout.setAttribute('aria-label', 'Rune bar');
      this.status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
      this.status.setAttribute('role', 'status');
      this.list = div({ display: 'flex', flexDirection: 'column', gap: '6px' });
      const is = (key: string, value?: string) => (entry: HTMLElement) =>
        entry.dataset[key] !== undefined && (value === undefined || entry.dataset[key] === value);
      this.search = new MenuSearchBar('Spells', () => this.list, [
        { id: 'learned', label: 'Learned', test: is('spellbookLocked', 'false') },
        { id: 'bar', label: 'On rune bar', test: is('spellbookEquipped', 'true') },
        { id: 'wands', label: 'Wands', test: is('wand') },
        { id: 'modifiers', label: 'Modifiers', test: is('magicModifier') },
        { id: 'learned-modifiers', label: 'Learned modifiers', test: is('learned', 'true') },
      ]);
      this.root.append(this.loadout, this.status, this.search.element, this.list, this.search.emptyNote);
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
    this.loadout = div({ display: 'flex', gap: '6px' });
    this.loadout.setAttribute('aria-label', 'Rune bar');
    this.status = div({ fontSize: '12px', minHeight: '16px', opacity: '.85' });
    this.status.dataset.spellbookStatus = '';
    this.list = div({ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', paddingRight: '2px' });
    card.append(header, this.loadout, this.status, this.list);
    this.root.appendChild(card);
    parent.appendChild(this.root);
  }

  /** The element the menu mounts as its Magic tab. */
  get element(): HTMLDivElement { return this.root; }

  /** Embedded, it is open whenever its tab is showing. */
  get isOpen(): boolean { return this.embedded ? shownInline(this.root) : this.root.style.display !== 'none'; }

  open(): void {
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
    const editing = this.customising && isMasterySpell(this.customising) ? this.customising : null;
    // Everything a row shows: spells, XP, slots, what is learned, and why an add is refused.
    const signature = JSON.stringify([this.state.unlockedMagic, equippedMagic(this.state), locked, this.state.spellMastery,
      this.state.learnedModifiers, this.state.wands, this.state.drawnWandId, this.customising, this.state.pendingRespawn !== null,
      editing ? modifiersFor(this.state, editing).map(id => slotModifierBlockedReason(this.state, editing, id)) : null]);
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
        cell.dataset.element = ability.element;
        const icon = document.createElement('span');
        setTempleRuneIcon(icon, id, false, 18);
        const label = document.createElement('span');
        label.textContent = ability.label;
        cell.append(icon, label);
        cell.style.border = '1px solid rgba(185,217,255,.55)';
      } else cell.textContent = `Slot ${slot + 6}`;
      this.loadout.appendChild(cell);
    }
    this.list.replaceChildren(...this.wandRows());
    for (const element of ELEMENT_ORDER) {
      const spells = LISTED_SPELLS.filter(ability => ability.element === element);
      if (!spells.length) continue;
      const heading = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
      heading.textContent = ELEMENT_LABELS[element];
      heading.dataset.element = element;
      heading.className = 'spell-school';
      heading.dataset.menuSearchHeading = '';
      this.list.appendChild(heading);
      for (const ability of spells) this.list.appendChild(this.row(ability.id, bar, locked));
    }
    if (this.embedded) this.list.append(...this.guideLines());
    this.search?.apply();
  }

  /** The wand belt. The menu page explains wands even when there are none. */
  private wandRows(): HTMLElement[] {
    const { wands } = this.state;
    if (!wands.length && !this.embedded) return [];
    const heading = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
    heading.textContent = `Wands · ${wands.length}/${MAX_WANDS}`;
    heading.dataset.menuSearchHeading = '';
    const note = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' });
    note.dataset.menuSearchHelp = '';
    note.textContent = 'A wand casts a spell with two modifiers, even ones you have not learned, for the spell’s own MP. It crumbles after its last charge. '
      + 'Find them in strongboxes and glitter drifts, and on raiders.';
    return [heading, note, ...wands.map(wand => {
      const drawn = wand.id === this.state.drawnWandId, name = wandName(this.state, wand);
      const row = div({ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '8px', background: 'rgba(255,255,255,.04)' });
      row.dataset.wand = wand.id;
      row.dataset.drawn = String(drawn);
      row.dataset.menuSearch = `wand ${drawn ? 'drawn' : ''}`;
      const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' });
      const title = div({ fontWeight: '700' });
      title.textContent = `${name} · ${wand.charges} charge${wand.charges === 1 ? '' : 's'}`;
      const detail = div({ fontSize: '11px', opacity: '.85' });
      detail.textContent = `${wand.modifiers.map(id => `${modifierDefinition(id).label}${knowsModifier(this.state, id) ? '' : ' (not learned)'}`).join(', ')} · ${castSummary(this.state, wand.spell, wand.modifiers)}`;
      text.append(title, detail);
      const draw = uiButton(drawn ? 'Put away' : 'Draw', () => this.apply(drawn ? putAwayWand(this.state) : drawWand(this.state, wand.id)));
      draw.dataset.wandDraw = '';
      draw.setAttribute('aria-label', `${drawn ? 'Put away' : 'Draw'} the ${name} wand`);
      const snap = uiButton(`Break · ${this.state.gameBalance.wands.dust} dust`, () => this.apply(breakWand(this.state, wand.id)));
      snap.dataset.wandBreak = '';
      snap.setAttribute('aria-label', `Break the ${name} wand for ${this.state.gameBalance.wands.dust} Arcane Dust`);
      row.append(text, draw, snap);
      return row;
    })];
  }

  /** How spells grow, every modifier and every colour: the reference half of the Magic tab. */
  private guideLines(): HTMLElement[] {
    const heading = (text: string) => {
      const line = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '8px' });
      line.textContent = text;
      line.dataset.menuSearchHeading = '';
      return line;
    };
    // Plain notes are help and step aside while searching; the lists below turn theirs into entries.
    const note = (text: string) => {
      const line = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' });
      line.textContent = text;
      line.dataset.menuSearchHelp = '';
      return line;
    };
    const entry = (line: HTMLElement, keywords: string) => {
      delete line.dataset.menuSearchHelp;
      line.dataset.menuSearch = keywords;
      return line;
    };
    const learned = SPELL_MODIFIER_IDS.filter(id => knowsModifier(this.state, id)).length;
    const lines: HTMLElement[] = [heading('How magic grows'),
      note('Modifiers change how a spell works. Each one you learn fits every spell it suits. Learn them from rune pages and glyph recipes, found on raiders, in caches, strongboxes and the wild, and filed at a Workbench.'),
      note(`Levels: each spell earns its own XP and climbs from level 1 to ${SPELL_MAX_LEVEL}. Damage spells earn it from the damage they deal to real enemies and from defeats, Shield from being raised in combat, and Levitation from time aloft. Burning and practice dummies give none. A level never changes a spell’s MP.`),
      note(`Slots: a spell starts with 1 modifier slot. A second opens at level ${SPELL_SLOT_LEVELS[0]} and a third at level ${SPELL_SLOT_LEVELS[1]}.`),
      note('Change modifiers anywhere, even mid-fight. A change works from the next cast and never resets a recovery. One element (Fire, Frost, Storm, Earth, Water or Air) per spell.'),
      note('Signature: give each spell a colour and a name of your own under Edit. Each colour carries a small echo of one glyph; the same glyph slotted replaces its echo.'),
      heading(`Every modifier · ${learned}/${SPELL_MODIFIER_IDS.length} learned`)];
    for (const id of SPELL_MODIFIER_IDS) {
      const definition = modifierDefinition(id);
      const fits = definition.fits.map(spell => MAGIC_ABILITIES.find(entry => entry.id === spell)?.label ?? spell).join(', ');
      const line = note(`${knowsModifier(this.state, id) ? '✓' : '○'} ${definition.label} — ${modifierSummary(this.state, id)} · fits ${fits}`);
      line.dataset.magicModifier = id;
      line.dataset.learned = String(knowsModifier(this.state, id));
      lines.push(entry(line, 'modifier'));
    }
    lines.push(heading('Reactions'), note('A status already on an enemy reacts when a spell of the right element hits it, whoever put it there. Try them on a practice dummy.'));
    for (const id of SPELL_REACTION_IDS) {
      const line = note(`${SPELL_REACTIONS[id].label} — ${SPELL_REACTIONS[id].summary}`);
      line.dataset.magicReaction = id;
      lines.push(entry(line, 'reaction'));
    }
    lines.push(heading('Colours'));
    for (const tint of SIGNATURE_TINT_IDS) {
      const unlocked = signatureTintUnlocked(this.state, tint);
      const fits = ECHO_FITS[SIGNATURE_TINTS[tint].echo].map(spell => MAGIC_ABILITIES.find(entry => entry.id === spell)?.label ?? spell).join(', ');
      const line = note(`${unlocked ? '✓' : '○'} ${SIGNATURE_TINTS[tint].label} — ${echoSummary(glyphBalance(this.state), SIGNATURE_TINTS[tint].echo)} · works on ${fits}`
        + ` · ${unlocked ? 'unlocked' : SIGNATURE_TINTS[tint].unlock}`);
      line.dataset.magicTint = tint;
      lines.push(entry(line, 'colour color signature'));
    }
    return lines;
  }

  /** The editor: modifier slots, what can go in them, the live result, then colour and name. */
  private editorLines(id: MasterySpellId): HTMLElement[] {
    const label = MAGIC_ABILITIES.find(entry => entry.id === id)!.label;
    const box = div({ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px', padding: '6px', borderRadius: '6px', background: 'rgba(0,0,0,.18)' });
    box.dataset.spellbookCustomiser = id;
    const small = (text: string) => { const line = div({ fontSize: '11px', opacity: '.8' }); line.textContent = text; return line; };
    const slots = modifierSlots(this.state, id);
    const slotted = slottedModifiers(this.state, id);
    box.appendChild(small(`Modifier slots ${Math.min(slotted.length, slots)}/${slots} · change anywhere, from the next cast`));
    const chips = div({ display: 'flex', flexWrap: 'wrap', gap: '4px' });
    slotted.forEach((modifier, index) => {
      const remove = uiButton(`${modifierDefinition(modifier).label} ✕`, () => this.apply(unslotModifier(this.state, id, modifier)));
      remove.dataset.spellbookUnslot = modifier;
      remove.setAttribute('aria-label', `Take ${modifierDefinition(modifier).label} out of ${label}`);
      remove.title = modifierSummary(this.state, modifier);
      if (index >= slots) { remove.style.opacity = '.55'; remove.title = `Needs level ${levelForSlot(index)} to act · ${remove.title}`; }
      chips.appendChild(remove);
    });
    for (let empty = slotted.length; empty < slots; empty++) {
      const hole = div({ fontSize: '11px', padding: '4px 8px', borderRadius: '6px', border: '1px dashed rgba(255,255,255,.3)', opacity: '.7' });
      hole.textContent = 'empty';
      hole.dataset.spellbookEmptySlot = String(empty);
      chips.appendChild(hole);
    }
    box.appendChild(chips);
    const live = castSummary(this.state, id);
    if (live) {
      const line = div({ fontSize: '11px', color: '#b9d9ff' });
      line.dataset.spellbookCast = id;
      line.textContent = live;
      box.appendChild(line);
    }
    const options = modifiersFor(this.state, id).filter(modifier => !slotted.includes(modifier));
    if (!options.length) {
      box.appendChild(small(SPELL_MODIFIER_IDS.some(modifier => !knowsModifier(this.state, modifier) && modifierDefinition(modifier).fits.includes(id))
        ? 'No more learned modifiers for this spell · find rune pages to learn more'
        : 'Every modifier for this spell is in use'));
    }
    for (const modifier of options) {
      const blocked = slotModifierBlockedReason(this.state, id, modifier);
      const add = uiButton(`Add ${modifierDefinition(modifier).label} — ${modifierSummary(this.state, modifier)}`,
        () => this.apply(slotModifier(this.state, id, modifier)));
      add.dataset.spellbookSlotModifier = modifier;
      Object.assign(add.style, { textAlign: 'left', whiteSpace: 'normal', fontSize: '11px', lineHeight: '1.3' });
      add.setAttribute('aria-label', `Add ${modifierDefinition(modifier).label} to ${label}`);
      add.disabled = blocked !== null;
      if (blocked) add.title = blocked;
      box.appendChild(add);
    }
    box.appendChild(small('Colour · each carries a small echo of one glyph'));
    const tints = div({ display: 'flex', flexWrap: 'wrap', gap: '4px' });
    const current = spellMastery(this.state, id).tint ?? null;
    for (const tint of [null, ...SIGNATURE_TINT_IDS]) {
      const unlocked = tint === null || signatureTintUnlocked(this.state, tint);
      const chip = uiButton(tint ? SIGNATURE_TINTS[tint].label : 'Own', () => this.apply(setSpellTint(this.state, id, tint)));
      chip.dataset.spellbookTint = tint ?? 'own';
      chip.setAttribute('aria-pressed', String(current === tint));
      if (tint) chip.style.borderColor = `#${SIGNATURE_TINTS[tint].color.toString(16).padStart(6, '0')}`;
      if (current === tint) chip.style.outline = '2px solid #b9d9ff';
      chip.disabled = !unlocked;
      chip.title = tint ? (unlocked ? echoText(this.state, tint, id) : `Locked · ${SIGNATURE_TINTS[tint].unlock}`) : `${label}'s own colour · no echo`;
      tints.appendChild(chip);
    }
    box.appendChild(tints);
    const echo = small(current ? echoText(this.state, current, id) : 'Own colour · no echo');
    echo.dataset.spellbookEcho = current ?? 'own';
    box.appendChild(echo);
    const nameRow = div({ display: 'flex', gap: '4px' });
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = SPELL_NAME_MAX;
    input.placeholder = label;
    input.value = this.nameDraft ?? spellMastery(this.state, id).name ?? '';
    input.setAttribute('aria-label', `Name for ${label}`);
    input.dataset.spellbookName = id;
    Object.assign(input.style, { flex: '1', minWidth: '0', font: '12px system-ui, sans-serif', padding: '4px 6px', borderRadius: '6px',
      border: '1px solid rgba(255,255,255,.25)', background: 'rgba(0,0,0,.3)', color: '#e8f0ea' });
    input.addEventListener('input', () => { this.nameDraft = input.value; });
    // Typing a name must not move the player or fire rune keys.
    input.addEventListener('keydown', event => event.stopPropagation());
    input.addEventListener('pointerdown', event => event.stopPropagation());
    const save = uiButton('Name', () => { const result = setSpellName(this.state, id, input.value); this.nameDraft = null; this.apply(result); });
    save.dataset.spellbookNameSave = id;
    save.setAttribute('aria-label', `Save the name for ${label}`);
    nameRow.append(input, save);
    box.appendChild(nameRow);
    return [box];
  }

  /** One plain hit at the spell's level, gear and staff in; null where a hit has no fixed size. */
  private hitFigure(id: MasterySpellId): number | null {
    return id === 'lightning' ? lightningDamage(this.state, 'raider')
      : id === 'flame-nova' || id === 'meteor' ? areaSpellDamage(this.state, areaSpellDefinition(this.state, id)) : null;
  }

  /** Level, what it adds, and the XP bar to the next one. */
  private levelLines(id: MasterySpellId): HTMLElement {
    const level = spellLevel(this.state, id), slots = modifierSlots(this.state, id), hit = this.hitFigure(id);
    const progress = spellLevelProgress(this.state, id);
    const box = div({ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', color: '#b9d9ff' });
    box.dataset.spellbookLevel = String(level);
    const line = div({});
    line.textContent = [`Level ${level}`, spellLevelBonus(this.state, id), hit === null ? null : `hits for ${hit}`,
      `${slots} modifier slot${slots === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
    const track = div({ height: '6px', borderRadius: '3px', background: 'rgba(0,0,0,.4)', overflow: 'hidden' });
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', `${MAGIC_ABILITIES.find(entry => entry.id === id)!.label} XP`);
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(progress?.needed ?? 1));
    track.setAttribute('aria-valuenow', String(progress?.into ?? 1));
    track.appendChild(div({ height: '100%', borderRadius: '3px', background: progress ? '#8fc1ff' : '#ffd24a',
      width: progress ? `${Math.floor(progress.into / progress.needed * 100)}%` : '100%' }));
    const note = div({ opacity: '.8' });
    note.textContent = progress ? [`${progress.into}/${progress.needed} XP to level ${level + 1}`, nextSlotText(level), XP_SOURCE[id]].filter(Boolean).join(' · ')
      : 'Mastered · top level';
    box.append(line, track, note);
    return box;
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
    row.dataset.element = ability.element;
    row.dataset.locked = String(!earned);
    row.dataset.equipped = String(slot >= 0);
    row.dataset.spellbookLocked = String(!earned);
    row.dataset.spellbookEquipped = String(slot >= 0);
    row.dataset.menuSearch = `spell ${ELEMENT_LABELS[ability.element]}${earned ? '' : ' locked'}${slot >= 0 ? ' rune bar equipped' : ''}`;
    const icon = document.createElement('span');
    setTempleRuneIcon(icon, id, !earned, 24);
    const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' });
    const name = div({ fontWeight: '700' });
    name.textContent = slot >= 0 ? `${ability.label} · slot ${slot + 6}` : ability.label;
    const detail = div({ fontSize: '11px', opacity: '.8' });
    detail.textContent = earned ? magicDescription(this.state, id) : `Locked · ${MAGIC_UNLOCK_SOURCE[id] ?? 'not yet earned'}`;
    text.append(name, detail);
    if (earned && isMasterySpell(id)) {
      text.append(this.levelLines(id));
      const set = slottedModifiers(this.state, id);
      const custom = spellMastery(this.state, id).name;
      const summary = div({ fontSize: '11px', opacity: '.85' });
      summary.dataset.spellbookModifiers = set.join(',');
      summary.textContent = [custom ? `“${custom}”` : null,
        set.length ? `Modifiers: ${set.map(modifier => modifierDefinition(modifier).label).join(', ')}` : null]
        .filter(Boolean).join(' · ');
      const open = this.customising === id;
      const toggle = uiButton(open ? 'Done' : 'Edit', () => {
        this.customising = open ? null : id; this.nameDraft = null; this.signature = ''; this.render();
      });
      toggle.dataset.spellbookCustomise = id;
      toggle.setAttribute('aria-label', `${open ? 'Close' : 'Edit'} ${ability.label}`);
      toggle.setAttribute('aria-expanded', String(open));
      Object.assign(toggle.style, { alignSelf: 'flex-start', fontSize: '11px', padding: '2px 8px', minHeight: '0' });
      if (summary.textContent) text.append(summary);
      text.append(toggle);
      if (open) text.append(...this.editorLines(id));
    }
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
