import {
  GLYPHS, GLYPH_STASH_CAP, REATTUNE_COINS_PER_PATH, SIGNATURE_TINTS, SPELL_NAME_PATTERN,
  type GlyphId, type SignatureTintId,
} from '../content/glyphs';
import { SPELL_MASTERY, isMasterySpell, type MasterySpellId } from '../content/spellPaths';
import { TEMPLE_IDS } from '../content/temples';
import { canRegisterHere } from './carriedBlueprints';
import { spendCoins } from './coins';
import { reconcileResourceStacks } from './inventoryStacks';
import { loadoutLockedReason, magicAbility, type MagicAbility } from './magicStatus';
import { serviceUnavailable } from './npcConsequences';
import { glyphSlots, spellGlyphs, spellMastery, spellRank } from './spellMastery';
import type { GameState, ResourceId, SpellMasteryState } from './state';

/**
 * Glyphs, re-attuning and spell signatures (magic-and-tools-plan.md, Phase 3b).
 * Crafting and socketing happen at a Workbench out of combat, like picking a
 * path. Re-attuning is a coin service at the magic shop. Signatures are
 * cosmetic and can change anywhere.
 */

type Result = { ok: boolean; message: string };

type MasteryChange = { [K in keyof SpellMasteryState]?: SpellMasteryState[K] | undefined };
function setMastery(state: GameState, spell: MasterySpellId, change: MasteryChange): void {
  state.spellMastery ??= {};
  const next = { ...spellMastery(state, spell), ...change } as SpellMasteryState;
  for (const key of ['glyphs', 'tint', 'name'] as const) {
    if (next[key] === undefined || (Array.isArray(next[key]) && next[key]!.length === 0)) delete next[key];
  }
  state.spellMastery[spell] = next;
}

export function knowsGlyph(state: GameState, glyph: GlyphId): boolean {
  return state.unlockedItemIds.includes(`${glyph}-glyph`);
}
export function stashedGlyphs(state: GameState, glyph: GlyphId): number {
  return state.glyphStash?.[glyph] ?? 0;
}
function changeStash(state: GameState, glyph: GlyphId, delta: number): void {
  state.glyphStash ??= {};
  const next = stashedGlyphs(state, glyph) + delta;
  if (next > 0) state.glyphStash[glyph] = next; else delete state.glyphStash[glyph];
}

/** Why glyph work cannot happen here right now, or null. */
function benchBlockedReason(state: GameState): string | null {
  if (state.pendingRespawn) return 'Cannot work glyphs while defeated';
  if (!canRegisterHere(state)) return 'Work glyphs at a Workbench';
  return loadoutLockedReason(state);
}

export function craftGlyphBlockedReason(state: GameState, glyph: GlyphId): string | null {
  if (!knowsGlyph(state, glyph)) return 'Glyph recipe not yet found';
  if (stashedGlyphs(state, glyph) >= GLYPH_STASH_CAP) return `You already hold ${GLYPH_STASH_CAP}`;
  const bench = benchBlockedReason(state);
  if (bench) return bench;
  const short = Object.entries(GLYPHS[glyph].cost).find(([resource, amount]) => state.inventory[resource as ResourceId] < (amount ?? 0));
  return short ? `Need ${short[1]} ${short[0].replace(/-/g, ' ')}` : null;
}

export function craftGlyph(state: GameState, glyph: GlyphId): Result {
  const blocked = craftGlyphBlockedReason(state, glyph);
  if (blocked) return { ok: false, message: blocked };
  for (const [resource, amount] of Object.entries(GLYPHS[glyph].cost)) {
    state.inventory[resource as ResourceId] -= amount ?? 0;
    reconcileResourceStacks(state, resource as ResourceId);
  }
  changeStash(state, glyph, 1);
  return { ok: true, message: `Crafted a ${GLYPHS[glyph].label} glyph` };
}

export function socketGlyphBlockedReason(state: GameState, spell: MasterySpellId, glyph: GlyphId): string | null {
  if (!state.unlockedMagic.includes(spell as MagicAbility)) return 'You have not learned that spell';
  if (!GLYPHS[glyph].fits.includes(spell)) return `${GLYPHS[glyph].label} does nothing for ${magicAbility(spell as MagicAbility).label}`;
  if (stashedGlyphs(state, glyph) <= 0) return `No ${GLYPHS[glyph].label} glyph crafted`;
  const glyphs = spellGlyphs(state, spell);
  if (glyphs.includes(glyph)) return `${GLYPHS[glyph].label} is already set in this spell`;
  if (glyphs.length >= glyphSlots(state, spell)) return glyphSlots(state, spell) === 0 ? 'Reach Rank II to open a glyph slot' : 'Every glyph slot is full';
  return benchBlockedReason(state);
}

export function socketGlyph(state: GameState, spell: MasterySpellId, glyph: GlyphId): Result {
  const blocked = socketGlyphBlockedReason(state, spell, glyph);
  if (blocked) return { ok: false, message: blocked };
  changeStash(state, glyph, -1);
  setMastery(state, spell, { glyphs: [...spellGlyphs(state, spell), glyph] });
  return { ok: true, message: `${GLYPHS[glyph].label} set in ${magicAbility(spell as MagicAbility).label}` };
}

export function unsocketGlyph(state: GameState, spell: MasterySpellId, glyph: GlyphId): Result {
  if (!spellGlyphs(state, spell).includes(glyph)) return { ok: false, message: 'That glyph is not set in this spell' };
  const bench = benchBlockedReason(state);
  if (bench) return { ok: false, message: bench };
  setMastery(state, spell, { glyphs: spellGlyphs(state, spell).filter(id => id !== glyph) });
  changeStash(state, glyph, 1);
  return { ok: true, message: `${GLYPHS[glyph].label} returned to your glyphs` };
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

/** Signature tints unlocked by deeds: temple guardians and a Rank III spell. */
export function signatureTintUnlocked(state: GameState, tint: SignatureTintId): boolean {
  if (tint === 'gilded') return state.unlockedMagic.some(id => isMasterySpell(id) && spellRank(state, id) >= 3);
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
