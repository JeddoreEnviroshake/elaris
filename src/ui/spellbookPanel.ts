import { setTempleRuneIcon } from './templeIcons';
import { div, uiButton } from './controls';
import {
  MAGIC_ABILITIES, MAGIC_LOADOUT_SLOTS, MAGIC_UNLOCK_SOURCE, equipMagic, equippedMagic, isMagicUnlocked,
  loadoutLockedReason, magicDescription, unequipMagic, type MagicAbility, type MagicElement,
} from '../simulation/magicStatus';
import type { GameState } from '../simulation/state';
import { RANK_NUMERALS, SPELL_MASTERY, isMasterySpell, type MasterySpellId } from '../content/spellPaths';
import {
  chosenPaths, nextRankUses, pendingPathPicks, rankOptions, spellMastery, spellRank,
} from '../simulation/spellMastery';
import { chooseSpellPath, pathChoiceBlockedReason } from '../simulation/spellPathChoice';
import {
  ECHO_FITS, GLYPHS, GLYPH_IDS, REATTUNE_COINS_PER_PATH, SIGNATURE_TINTS, SIGNATURE_TINT_IDS, SPELL_NAME_MAX, type SignatureTintId,
} from '../content/glyphs';
import {
  craftGlyph, craftGlyphBlockedReason, knowsGlyph, setSpellName, setSpellTint, signatureTintUnlocked, socketGlyph,
  socketGlyphBlockedReason, stashedGlyphs, unsocketGlyph,
} from '../simulation/spellGlyphs';
import { glyphSlots, spellGlyphs } from '../simulation/spellMastery';
import { stockedCostText } from './costs';

/** What a colour's echo does for one spell, or that it does nothing there. */
function echoText(tint: SignatureTintId, spell: MasterySpellId): string {
  const definition = SIGNATURE_TINTS[tint];
  return ECHO_FITS[definition.echo].includes(spell) ? definition.echoSummary : `${definition.label} · its echo of ${GLYPHS[definition.echo].label} does nothing for this spell`;
}

const ELEMENT_ORDER: readonly MagicElement[] = ['arcane', 'earth', 'fire', 'water', 'air'];
const ELEMENT_LABELS: Readonly<Record<MagicElement, string>> = {
  arcane: 'Arcane', earth: 'Earth', fire: 'Fire', water: 'Water', air: 'Air',
};

/**
 * The spellbook: every spell, grouped by element. Earned spells can be put on
 * or taken off the four-slot rune bar; locked ones say where they are earned.
 * Changes go through simulation/magicStatus, which refuses them in danger
 * phases and combat.
 *
 * It runs twice: as the dialog behind the rune bar's 📖 button, and embedded
 * as the menu's Magic tab, where it also lays out every spell's full path tree
 * and how magic grows.
 */
export class SpellbookPanel {
  private readonly root: HTMLDivElement;
  private readonly list: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly loadout: HTMLDivElement;
  /** Rebuilt only when what it shows changes, so a tap never lands on a replaced button. */
  private signature = '';
  /** The spell whose glyphs and signature are open for editing. */
  private customising: MagicAbility | null = null;
  /** A name being typed, kept across a rebuild. */
  private nameDraft: string | null = null;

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
      this.root.append(this.loadout, this.status, this.list);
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
  get isOpen(): boolean { return this.embedded ? this.root.getClientRects().length > 0 : this.root.style.display !== 'none'; }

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
    // Mastery, and whether a waiting path can be picked here (it needs a workbench in reach).
    const mastery = this.state.unlockedMagic.filter(isMasterySpell)
      .map(id => [id, spellMastery(this.state, id), pendingPathPicks(this.state, id) > 0 ? pathChoiceBlockedReason(this.state, id) : null]);
    // Glyph work depends on the bench, the stash and the bag, so all three are part of what is shown.
    const glyphWork = GLYPH_IDS.map(glyph => [stashedGlyphs(this.state, glyph), craftGlyphBlockedReason(this.state, glyph)]);
    const editing = this.customising && isMasterySpell(this.customising) ? this.customising : null;
    const signature = JSON.stringify([this.state.unlockedMagic, equippedMagic(this.state), locked, mastery, glyphWork, this.customising,
      editing ? GLYPH_IDS.map(glyph => socketGlyphBlockedReason(this.state, editing, glyph)) : null]);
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
    this.list.replaceChildren();
    for (const element of ELEMENT_ORDER) {
      const spells = MAGIC_ABILITIES.filter(ability => ability.element === element);
      if (!spells.length) continue;
      const heading = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '4px' });
      heading.textContent = ELEMENT_LABELS[element];
      heading.dataset.element = element;
      heading.className = 'spell-school';
      this.list.appendChild(heading);
      for (const ability of spells) this.list.appendChild(this.row(ability.id, bar, locked));
    }
    this.list.append(...this.glyphWorkshop());
    if (this.embedded) this.list.append(...this.guideLines());
  }

  /** Every path of a spell, rank by rank, with the one taken marked. Only the menu tab shows it. */
  private pathTree(id: MasterySpellId): HTMLElement {
    const tree = div({ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '11px', marginTop: '2px' });
    tree.dataset.magicPathTree = id;
    const taken = spellMastery(this.state, id).paths;
    const reached = spellRank(this.state, id);
    SPELL_MASTERY[id].ranks.forEach((options, step) => {
      const rank = step + 2;
      const heading = div({ fontWeight: '700', opacity: '.8', marginTop: '2px' });
      heading.textContent = `Rank ${RANK_NUMERALS[rank - 1]} · ${SPELL_MASTERY[id].rankUses[step]} ${SPELL_MASTERY[id].useLabel}`
        + (reached >= rank ? '' : ' · not reached');
      tree.appendChild(heading);
      options.forEach((option, index) => {
        const chosen = taken[step] === index;
        const line = div({ paddingLeft: '8px', opacity: chosen ? '1' : '.72', color: chosen ? '#ffe08a' : '' });
        line.dataset.magicPath = `${id}:${step}:${index}`;
        line.dataset.chosen = String(chosen);
        line.textContent = `${chosen ? '✓ ' : '· '}${option.label} — ${option.summary}`;
        tree.appendChild(line);
      });
    });
    return tree;
  }

  /** How spells grow, every glyph and every colour: the reference half of the Magic tab. */
  private guideLines(): HTMLElement[] {
    const heading = (text: string) => {
      const line = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '8px' });
      line.textContent = text;
      return line;
    };
    const note = (text: string) => { const line = div({ fontSize: '11px', opacity: '.85', lineHeight: '1.4' }); line.textContent = text; return line; };
    const lines: HTMLElement[] = [heading('How magic grows'),
      note('Ranks: every spell reaches Rank II and Rank III by use, landed hits for most spells. Each rank opens one path; choose it here while standing at a Workbench.'),
      note('Glyph slots: Rank II opens one, Rank III a second. Craft glyphs from found recipes and set or swap them at a Workbench, out of combat.'),
      note(`Re-attune: the magic shop clears a spell's paths for ${REATTUNE_COINS_PER_PATH} coins per path so you can choose again. Glyphs and progress stay.`),
      note('Signature: give each spell a colour and a name of your own under Customise. Each colour carries a small echo of one glyph; a socketed glyph of the same kind replaces its echo.'),
      heading('Every glyph')];
    for (const glyph of GLYPH_IDS) {
      const definition = GLYPHS[glyph];
      const fits = definition.fits.map(spell => MAGIC_ABILITIES.find(entry => entry.id === spell)?.label ?? spell).join(', ');
      const line = note(`${definition.label}${knowsGlyph(this.state, glyph) ? '' : ' (recipe not found)'} — ${definition.summary} · fits ${fits}`);
      line.dataset.magicGlyph = glyph;
      lines.push(line);
    }
    lines.push(heading('Colours'));
    for (const tint of SIGNATURE_TINT_IDS) {
      const unlocked = signatureTintUnlocked(this.state, tint);
      const fits = ECHO_FITS[SIGNATURE_TINTS[tint].echo].map(spell => MAGIC_ABILITIES.find(entry => entry.id === spell)?.label ?? spell).join(', ');
      const line = note(`${unlocked ? '✓' : '○'} ${SIGNATURE_TINTS[tint].label} — ${SIGNATURE_TINTS[tint].echoSummary} · works on ${fits}`
        + ` · ${unlocked ? 'unlocked' : SIGNATURE_TINTS[tint].unlock}`);
      line.dataset.magicTint = tint;
      lines.push(line);
    }
    return lines;
  }

  /** Craft glyphs from found recipes, at a Workbench. */
  private glyphWorkshop(): HTMLElement[] {
    const heading = div({ fontSize: '11px', letterSpacing: '.08em', textTransform: 'uppercase', opacity: '.65', marginTop: '8px' });
    heading.textContent = 'Glyphs';
    const known = GLYPH_IDS.filter(glyph => knowsGlyph(this.state, glyph));
    if (!known.length) {
      const none = div({ fontSize: '11px', opacity: '.75' });
      none.textContent = 'No glyph recipes yet · found as paper on raiders, in storm caches, strongboxes and the wild';
      return [heading, none];
    }
    const rows = known.map(glyph => {
      const definition = GLYPHS[glyph];
      const blocked = craftGlyphBlockedReason(this.state, glyph);
      const button = uiButton(`Craft ${definition.label} · ${stockedCostText(this.state, definition.cost)} · held ${stashedGlyphs(this.state, glyph)}`,
        () => this.apply(craftGlyph(this.state, glyph)));
      button.dataset.spellbookCraftGlyph = glyph;
      Object.assign(button.style, { textAlign: 'left', whiteSpace: 'normal', fontSize: '11px' });
      button.setAttribute('aria-label', `Craft ${definition.label} glyph: ${definition.summary}`);
      button.disabled = blocked !== null;
      button.title = blocked ?? definition.summary;
      return button;
    });
    return [heading, ...rows];
  }

  /** Glyph slots, signature tint and name for one spell. */
  private customiseLines(id: MasterySpellId): HTMLElement[] {
    const label = MAGIC_ABILITIES.find(entry => entry.id === id)!.label;
    const box = div({ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '4px', padding: '6px', borderRadius: '6px', background: 'rgba(0,0,0,.18)' });
    box.dataset.spellbookCustomiser = id;
    const small = (text: string) => { const line = div({ fontSize: '11px', opacity: '.8' }); line.textContent = text; return line; };
    const slots = glyphSlots(this.state, id);
    const set = spellGlyphs(this.state, id);
    box.appendChild(small(slots ? `Glyph slots ${set.length}/${slots} · swap at a Workbench out of combat` : 'Glyph slots open at Rank II'));
    for (const glyph of set) {
      const remove = uiButton(`Remove ${GLYPHS[glyph].label}`, () => this.apply(unsocketGlyph(this.state, id, glyph)));
      remove.dataset.spellbookUnsocket = glyph;
      box.appendChild(remove);
    }
    if (set.length < slots) {
      for (const glyph of GLYPH_IDS.filter(candidate => GLYPHS[candidate].fits.includes(id) && !set.includes(candidate) && stashedGlyphs(this.state, candidate) > 0)) {
        const blocked = socketGlyphBlockedReason(this.state, id, glyph);
        const socket = uiButton(`Set ${GLYPHS[glyph].label} — ${GLYPHS[glyph].summary}`, () => this.apply(socketGlyph(this.state, id, glyph)));
        socket.dataset.spellbookSocket = glyph;
        Object.assign(socket.style, { textAlign: 'left', whiteSpace: 'normal', fontSize: '11px' });
        socket.setAttribute('aria-label', `Set ${GLYPHS[glyph].label} glyph in ${label}`);
        socket.disabled = blocked !== null;
        if (blocked) socket.title = blocked;
        box.appendChild(socket);
      }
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
      chip.title = tint ? (unlocked ? echoText(tint, id) : `Locked · ${SIGNATURE_TINTS[tint].unlock}`) : `${label}'s own colour · no echo`;
      tints.appendChild(chip);
    }
    box.appendChild(tints);
    const echo = small(current ? echoText(current, id) : 'Own colour · no echo');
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

  /** Rank, the paths taken, progress to the next rank, and the path cards when a rank is waiting. */
  private masteryLines(id: MasterySpellId): HTMLElement[] {
    const rank = spellRank(this.state, id);
    const taken = chosenPaths(this.state, id).map(option => option.label);
    const next = nextRankUses(this.state, id);
    const line = div({ fontSize: '11px', color: '#b9d9ff' });
    line.dataset.spellbookRank = String(rank);
    const progress = next === null ? 'mastered' : `${spellMastery(this.state, id).uses}/${next} ${SPELL_MASTERY[id].useLabel} to Rank ${RANK_NUMERALS[rank]}`;
    line.textContent = [`Rank ${RANK_NUMERALS[rank - 1]}`, ...taken, progress].join(' · ');
    const lines: HTMLElement[] = [line];
    if (pendingPathPicks(this.state, id) <= 0) return lines;
    const pickRank = spellMastery(this.state, id).paths.length + 2;
    const blocked = pathChoiceBlockedReason(this.state, id);
    const heading = div({ fontSize: '11px', fontWeight: '700', color: '#ffd28a', marginTop: '2px' });
    heading.textContent = `Rank ${RANK_NUMERALS[pickRank - 1]} reached · choose a path${blocked ? ` · ${blocked}` : ''}`;
    lines.push(heading);
    const cards = div({ display: 'flex', flexDirection: 'column', gap: '4px' });
    const spellLabel = MAGIC_ABILITIES.find(entry => entry.id === id)!.label;
    rankOptions(id, pickRank).forEach((option, index) => {
      const card = uiButton(`${option.label} — ${option.summary}`, () => this.apply(chooseSpellPath(this.state, id, index)));
      card.dataset.spellbookPath = `${id}:${index}`;
      Object.assign(card.style, { textAlign: 'left', whiteSpace: 'normal', fontSize: '11px', lineHeight: '1.3' });
      card.setAttribute('aria-label', `Choose ${option.label} for ${spellLabel}: ${option.summary}`);
      card.disabled = blocked !== null;
      if (blocked) card.title = blocked;
      cards.appendChild(card);
    });
    lines.push(cards);
    return lines;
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
    const icon = document.createElement('span');
    setTempleRuneIcon(icon, id, !earned, 24);
    const text = div({ flex: '1', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '2px' });
    const name = div({ fontWeight: '700' });
    name.textContent = slot >= 0 ? `${ability.label} · slot ${slot + 6}` : ability.label;
    const detail = div({ fontSize: '11px', opacity: '.8' });
    detail.textContent = earned ? magicDescription(this.state, id) : `Locked · ${MAGIC_UNLOCK_SOURCE[id] ?? 'not yet earned'}`;
    text.append(name, detail);
    if (this.embedded && isMasterySpell(id)) text.append(this.pathTree(id));
    if (earned && isMasterySpell(id)) {
      text.append(...this.masteryLines(id));
      const set = spellGlyphs(this.state, id);
      const custom = spellMastery(this.state, id).name;
      const summary = div({ fontSize: '11px', opacity: '.85' });
      summary.dataset.spellbookGlyphs = set.join(',');
      summary.textContent = [custom ? `“${custom}”` : null,
        glyphSlots(this.state, id) ? `Glyphs: ${set.length ? set.map(glyph => GLYPHS[glyph].label).join(', ') : 'none set'}` : null]
        .filter(Boolean).join(' · ');
      const open = this.customising === id;
      const toggle = uiButton(open ? 'Done' : 'Customise', () => {
        this.customising = open ? null : id; this.nameDraft = null; this.signature = ''; this.render();
      });
      toggle.dataset.spellbookCustomise = id;
      toggle.setAttribute('aria-label', `${open ? 'Close' : 'Customise'} ${ability.label}`);
      toggle.setAttribute('aria-expanded', String(open));
      Object.assign(toggle.style, { alignSelf: 'flex-start', fontSize: '11px', padding: '2px 8px', minHeight: '0' });
      if (summary.textContent) text.append(summary);
      text.append(toggle);
      if (open) text.append(...this.customiseLines(id));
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
