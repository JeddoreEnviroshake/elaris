import { REATTUNE_COINS_PER_PATH, type GlyphId } from '../content/glyphs';
import { SPELL_MASTERY, type MasterySpellId } from '../content/spellPaths';
import { spendCoins } from './coins';
import { magicAbility, type MagicAbility } from './magicStatus';
import { serviceUnavailable } from './npcConsequences';
import { knowsModifier } from './spellModifierSlots';
import { spellMastery } from './spellMastery';
import type { GameState, SpellMasteryState } from './state';

/**
 * Re-attuning (magic-and-tools-plan.md, Phase 3b).
 * Glyphs are modifiers since spell-modifiers-plan.md: learned once and slotted
 * like any other (spellModifierSlots.ts). Re-attuning is dormant with paths
 * retired.
 */

type Result = { ok: boolean; message: string };

type MasteryChange = { [K in keyof SpellMasteryState]?: SpellMasteryState[K] | undefined };
function setMastery(state: GameState, spell: MasterySpellId, change: MasteryChange): void {
  state.spellMastery ??= {};
  const next = { ...spellMastery(state, spell), ...change } as SpellMasteryState;
  if (!next.modifiers?.length) delete next.modifiers;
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

/** Every spell with mastery data, for the re-attune service rows. */
export function reattunableSpells(state: GameState): MasterySpellId[] {
  return (Object.keys(SPELL_MASTERY) as MasterySpellId[]).filter(id => spellMastery(state, id).paths.length > 0);
}
