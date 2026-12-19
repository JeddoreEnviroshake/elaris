import {
  REATTUNE_COINS_PER_PATH, SIGNATURE_TINTS, SPELL_NAME_PATTERN,
  type GlyphId, type SignatureTintId,
} from '../content/glyphs';
import { SPELL_SLOT_LEVELS } from '../content/spellLevels';
import { SPELL_MASTERY, isMasterySpell, type MasterySpellId } from '../content/spellPaths';
import { TEMPLE_IDS } from '../content/temples';
import { spendCoins } from './coins';
import { magicAbility, type MagicAbility } from './magicStatus';
import { serviceUnavailable } from './npcConsequences';
import { knowsModifier } from './spellModifierSlots';
import { spellLevel, spellMastery } from './spellMastery';
import type { GameState, SpellMasteryState } from './state';

/**
 * Re-attuning and spell signatures (magic-and-tools-plan.md, Phase 3b).
 * Glyphs are modifiers since spell-modifiers-plan.md: learned once and slotted
 * like any other (spellModifierSlots.ts). Re-attuning is dormant with paths
 * retired. Signatures are cosmetic and can change anywhere.
 */

type Result = { ok: boolean; message: string };

type MasteryChange = { [K in keyof SpellMasteryState]?: SpellMasteryState[K] | undefined };
function setMastery(state: GameState, spell: MasterySpellId, change: MasteryChange): void {
  state.spellMastery ??= {};
  const next = { ...spellMastery(state, spell), ...change } as SpellMasteryState;
  for (const key of ['modifiers', 'tint', 'name'] as const) {
    if (next[key] === undefined || (Array.isArray(next[key]) && next[key]!.length === 0)) delete next[key];
  }
  state.spellMastery[spell] = next;
}

/** A glyph is a modifier now: learned once from its recipe (spell-modifiers-plan.md). */
export function knowsGlyph(state: GameState, glyph: GlyphId): boolean {
  return knowsModifier(state, glyph);
}

/** Coins to re-attune, or 0 when there is nothing to undo. */
export function reattuneCost(state: GameState, spell: MasterySpellId): number {
  return spellMastery(state, spell).paths.length * REATTUNE_COINS_PER_PATH;
}

export function reattuneBlockedReason(state: GameState, spell: MasterySpellId): string | null {
  const closed = serviceUnavailable(state, 'magic-shop');
  if (closed) return closed;
  const cost = reattuneCost(state, spell);
  if (cost <= 0) return 'No paths to re-attune';
  return state.coins < cost ? `Need ${cost - state.coins} more coins` : null;
}

/** Clear every path a spell has picked so its ranks can be spent again. Glyphs stay set. */
export function reattuneSpell(state: GameState, spell: MasterySpellId): Result {
  const blocked = reattuneBlockedReason(state, spell);
  if (blocked) return { ok: false, message: blocked };
  const label = magicAbility(spell as MagicAbility).label;
  const paid = spendCoins(state, reattuneCost(state, spell), `Re-attuned ${label} · choose its paths again at a Workbench`);
  if (!paid.ok) return paid;
  setMastery(state, spell, { paths: [] });
  return paid;
}

/** Signature tints unlocked by deeds: temple guardians and a level 6 spell. */
export function signatureTintUnlocked(state: GameState, tint: SignatureTintId): boolean {
  if (tint === 'gilded') return state.unlockedMagic.some(id => isMasterySpell(id) && spellLevel(state, id) >= SPELL_SLOT_LEVELS[1]);
  const temple = ({ verdant: 'earth', ember: 'fire', frost: 'water', storm: 'air' } as const)[tint];
  return TEMPLE_IDS.includes(temple) && state.elementalTemples.temples[temple].bossDefeated;
}

/** Set or clear a spell's tint (null = its own colour). Cosmetic, so it works anywhere. */
export function setSpellTint(state: GameState, spell: MasterySpellId, tint: SignatureTintId | null): Result {
  if (!state.unlockedMagic.includes(spell as MagicAbility)) return { ok: false, message: 'You have not learned that spell' };
  if (tint && !signatureTintUnlocked(state, tint)) return { ok: false, message: `${SIGNATURE_TINTS[tint].label} is locked · ${SIGNATURE_TINTS[tint].unlock}` };
  setMastery(state, spell, { tint: tint ?? undefined });
  return { ok: true, message: tint ? `${magicAbility(spell as MagicAbility).label} now burns ${SIGNATURE_TINTS[tint].label}` : 'Colour reset' };
}

/** Name a spell; an empty name restores the book name. */
export function setSpellName(state: GameState, spell: MasterySpellId, raw: string): Result {
  if (!state.unlockedMagic.includes(spell as MagicAbility)) return { ok: false, message: 'You have not learned that spell' };
  const name = raw.replace(/\s+/g, ' ').trim();
  const book = magicAbility(spell as MagicAbility).label;
  if (!name || name === book) { setMastery(state, spell, { name: undefined }); return { ok: true, message: `Named ${book} again` }; }
  if (!SPELL_NAME_PATTERN.test(name)) return { ok: false, message: 'Names use letters, numbers, spaces, apostrophes and hyphens, up to 20' };
  setMastery(state, spell, { name });
  return { ok: true, message: `${book} is now “${name}”` };
}

/** Every spell with mastery data, for the re-attune service rows. */
export function reattunableSpells(state: GameState): MasterySpellId[] {
  return (Object.keys(SPELL_MASTERY) as MasterySpellId[]).filter(id => spellMastery(state, id).paths.length > 0);
}
