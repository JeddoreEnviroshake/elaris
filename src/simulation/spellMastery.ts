import {
  MASTERY_SPELL_IDS, SPELL_MASTERY, SPELL_MAX_RANK, isMasterySpell,
  type MasterySpellId, type SpellPathMods, type SpellPathOption,
} from '../content/spellPaths';
import type { MagicAbility } from './magicStatus';
import { ECHO_FITS, SIGNATURE_TINTS, createDefaultGlyphBalance, isGlyphId, type GlyphBalance, type GlyphId } from '../content/glyphs';
import { TILE_SIZE } from '../config/platform';
import type { EditableAreaSpellBalance, EditableSpellBalance, GameState, SpellMasteryState } from './state';

/**
 * Spell mastery (magic-and-tools-plan.md, "Spell upgrades").
 *
 * Use earns ranks; ranks earn choices. A rank adds nothing by itself: the
 * player spends it on a path at a workbench, and the path reshapes the spell.
 * `applySpellPaths` and `applyBoltPaths` are the only places paths touch
 * numbers, and every spell reads its balance through them, so the caster, the
 * rune bar and the spellbook can never disagree.
 */

type BoltBalance = GameState['gameBalance']['lightning'];

export interface MasteryRankUp { spell: MasterySpellId; rank: number }

const rankUps = new WeakMap<GameState, MasteryRankUp[]>();

/** Ranks reached since the last read, for the "Rank II" toast. Presentation only. */
export function takeMasteryRankUps(state: GameState): MasteryRankUp[] {
  const events = rankUps.get(state) ?? [];
  rankUps.delete(state);
  return events;
}

export function spellMastery(state: GameState, spell: MasterySpellId): SpellMasteryState {
  return state.spellMastery?.[spell] ?? { uses: 0, paths: [] };
}

/** I, II or III, from uses alone; a reached rank waits for its pick but still counts. */
export function spellRank(state: GameState, spell: MasterySpellId): number {
  const { uses } = spellMastery(state, spell);
  const [second, third] = SPELL_MASTERY[spell].rankUses;
  return 1 + (uses >= second ? 1 : 0) + (uses >= third ? 1 : 0);
}

/** Ranks reached whose path has not been chosen yet. */
/** Paths are retired (spell-modifiers-plan.md): a rank opens a modifier slot instead, so nothing is ever waiting. */
export function pendingPathPicks(_state: GameState, _spell: MasterySpellId): number {
  return 0;
}

/** Any earned spell waiting on a path pick, for the spellbook badge. */
export function anyPendingPathPick(state: GameState): boolean {
  return state.unlockedMagic.some(id => isMasterySpell(id) && pendingPathPicks(state, id) > 0);
}

/** Uses needed for the next rank, or null at Rank III. */
export function nextRankUses(state: GameState, spell: MasterySpellId): number | null {
  const rank = spellRank(state, spell);
  return rank >= SPELL_MAX_RANK ? null : SPELL_MASTERY[spell].rankUses[rank - 1]!;
}

/** The options a rank (2 or 3) offers. */
export function rankOptions(spell: MasterySpellId, rank: number): readonly SpellPathOption[] {
  return SPELL_MASTERY[spell].ranks[rank - 2] ?? [];
}

/** The paths picked so far, Rank II first. */
export function chosenPaths(state: GameState, spell: MasterySpellId): SpellPathOption[] {
  return spellMastery(state, spell).paths
    .map((choice, index) => rankOptions(spell, index + 2)[choice])
    .filter((option): option is SpellPathOption => option !== undefined);
}

/**
 * Count one use of a spell the player has earned. Uses stop counting at
 * Rank III, so the saved number stays small. Returns the rank just reached, or 0.
 */
export function recordSpellUse(state: GameState, spell: MagicAbility | MasterySpellId, amount = 1): number {
  if (!isMasterySpell(spell) || amount <= 0 || !state.unlockedMagic.includes(spell as MagicAbility)) return 0;
  const cap = SPELL_MASTERY[spell].rankUses[1];
  const current = spellMastery(state, spell);
  if (current.uses >= cap) return 0;
  const before = spellRank(state, spell);
  state.spellMastery ??= {};
  state.spellMastery[spell] = { ...current, uses: Math.min(cap, current.uses + Math.floor(amount)), paths: [...current.paths] };
  const after = spellRank(state, spell);
  if (after <= before) return 0;
  const events = rankUps.get(state) ?? [];
  rankUps.set(state, events);
  events.push({ spell, rank: after });
  return after;
}

/* -------------------------------------------------------------------------- */
/* Folding paths into numbers                                                  */
/* -------------------------------------------------------------------------- */

interface CombinedMods {
  manaCostAdd: number; manaCostBps: number; cooldownBps: number; rangeBps: number; radiusBps: number;
  damageBps: number; baseDamageAdd: number; maxTargetsAdd: number; maxTargetsSet?: number; hopFalloffSet?: number;
  delayBps: number; burnDamageBps: number; burnPulsesBps: number; burnOff: boolean; stunBps: number; stunSet?: number;
  speedBps: number; damagePerManaBps: number; durationBps: number; durationAdd: number; liftAdd: number; liftBps: number;
  manaPerSecondAdd: number; meteorCount: number; healPerHit: number; healOnCast: number;
}

const BPS = 10_000;
const scale = (a: number, b: number) => Math.round(a * b / BPS);

/** Every chosen path's mods merged: scales multiply, additions sum, sets take the last pick. */
export function combinedPathMods(state: GameState, spell: MasterySpellId): CombinedMods {
  const combined: CombinedMods = {
    manaCostAdd: 0, manaCostBps: BPS, cooldownBps: BPS, rangeBps: BPS, radiusBps: BPS, damageBps: BPS, baseDamageAdd: 0,
    maxTargetsAdd: 0, delayBps: BPS, burnDamageBps: BPS, burnPulsesBps: BPS, burnOff: false, stunBps: BPS, speedBps: BPS,
    damagePerManaBps: BPS, durationBps: BPS, durationAdd: 0, liftAdd: 0, liftBps: BPS, manaPerSecondAdd: 0,
    meteorCount: 1, healPerHit: 0, healOnCast: 0,
  };
  for (const { mods } of chosenPaths(state, spell)) mergeMods(combined, mods);
  // Reach glyph (or Storm's echo of it): the one glyph that is only a number.
  const reach = glyphPower(state, spell, 'reach');
  if (reach) combined.rangeBps = scale(combined.rangeBps, reach === 'full' ? glyphBalance(state).reach.rangeBps : glyphBalance(state).reach.echoRangeBps);
  return combined;
}

function mergeMods(into: CombinedMods, mods: SpellPathMods): void {
  const bps = ['manaCostBps', 'cooldownBps', 'rangeBps', 'radiusBps', 'damageBps', 'delayBps', 'burnDamageBps', 'burnPulsesBps',
    'stunBps', 'speedBps', 'damagePerManaBps', 'durationBps', 'liftBps'] as const;
  for (const key of bps) if (mods[key] !== undefined) into[key] = scale(into[key], mods[key]!);
  const adds = ['manaCostAdd', 'baseDamageAdd', 'maxTargetsAdd', 'durationAdd', 'liftAdd', 'manaPerSecondAdd', 'healPerHit', 'healOnCast'] as const;
  for (const key of adds) if (mods[key] !== undefined) into[key] += mods[key]!;
  if (mods.maxTargetsSet !== undefined) into.maxTargetsSet = mods.maxTargetsSet;
  if (mods.hopFalloffSet !== undefined) into.hopFalloffSet = mods.hopFalloffSet;
  if (mods.stunSet !== undefined) into.stunSet = mods.stunSet;
  if (mods.meteorCount !== undefined) into.meteorCount = mods.meteorCount;
  if (mods.burnOff) into.burnOff = true;
}

/** A cost a path changes, never free when the spell was not free. */
function cost(base: number, mods: CombinedMods): number {
  const value = scale(base, mods.manaCostBps) + mods.manaCostAdd;
  return base > 0 ? Math.max(1, value) : Math.max(0, value);
}
const positive = (value: number) => Math.max(1, value);

function applyArea(base: EditableAreaSpellBalance, mods: CombinedMods): EditableAreaSpellBalance {
  const damage = scale(base.baseDamage, mods.damageBps) + mods.baseDamageAdd;
  const stun = mods.stunSet ?? scale(base.stunTicks, mods.stunBps);
  return {
    manaCost: cost(base.manaCost, mods),
    cooldownTicks: positive(scale(base.cooldownTicks, mods.cooldownBps)),
    rangePx: Math.max(0, scale(base.rangePx, mods.rangeBps)),
    radiusPx: positive(scale(base.radiusPx, mods.radiusBps)),
    baseDamage: base.baseDamage > 0 ? Math.max(1, damage) : Math.max(0, damage),
    bonusScaleBps: Math.max(0, scale(base.bonusScaleBps, mods.damageBps)),
    maxTargets: positive(mods.maxTargetsSet ?? base.maxTargets + mods.maxTargetsAdd),
    delayTicks: Math.max(0, scale(base.delayTicks, mods.delayBps)),
    hopFalloffBps: mods.hopFalloffSet ?? base.hopFalloffBps,
    burnDamage: mods.burnOff ? 0 : Math.max(0, scale(base.burnDamage, mods.burnDamageBps)),
    burnPulses: mods.burnOff ? 0 : Math.max(0, scale(base.burnPulses, mods.burnPulsesBps)),
    stunTicks: Math.max(0, stun),
  };
}

/** Whether any spell has a path picked; with none, every balance passes through untouched. */
function anyPathChosen(state: GameState): boolean {
  for (const id of MASTERY_SPELL_IDS) if (spellMastery(state, id).paths.length || glyphPower(state, id, 'reach')) return true;
  return false;
}

/**
 * The published spell balance with this player's paths folded in. With no
 * path picked it is the published object itself; otherwise a fresh fold, so
 * an in-place Admin edit is never hidden behind a stale copy.
 */
export function applySpellPaths(state: GameState, raw: EditableSpellBalance): EditableSpellBalance {
  if (!anyPathChosen(state)) return raw;
  const fireball = combinedPathMods(state, 'fireball');
  const levitation = combinedPathMods(state, 'levitation');
  const shield = combinedPathMods(state, 'shield');
  const value: EditableSpellBalance = {
    fireball: {
      cooldownTicks: positive(scale(raw.fireball.cooldownTicks, fireball.cooldownBps)),
      rangePx: Math.max(0, scale(raw.fireball.rangePx, fireball.rangeBps)),
      speedPxPerSecond: positive(scale(raw.fireball.speedPxPerSecond, fireball.speedBps)),
      // Fireball paths only ever raise damage per MP (the Fire Temple is tuned to it).
      damagePerManaBps: Math.max(raw.fireball.damagePerManaBps, scale(raw.fireball.damagePerManaBps, fireball.damagePerManaBps)),
    },
    levitation: {
      manaPerSecond: raw.levitation.manaPerSecond > 0
        ? Math.max(1, raw.levitation.manaPerSecond + levitation.manaPerSecondAdd) : 0,
      liftMilliblocks: positive(scale(raw.levitation.liftMilliblocks, levitation.liftBps) + levitation.liftAdd),
      cooldownTicks: positive(scale(raw.levitation.cooldownTicks, levitation.cooldownBps)),
    },
    shield: {
      manaCost: cost(raw.shield.manaCost, shield),
      durationTicks: positive(scale(raw.shield.durationTicks, shield.durationBps) + shield.durationAdd),
      cooldownTicks: positive(scale(raw.shield.cooldownTicks, shield.cooldownBps)),
    },
    area: {
      'chain-lightning': applyArea(raw.area['chain-lightning'], combinedPathMods(state, 'chain-lightning')),
      'flame-nova': applyArea(raw.area['flame-nova'], combinedPathMods(state, 'flame-nova')),
      meteor: applyArea(raw.area.meteor, combinedPathMods(state, 'meteor')),
    },
  };
  return value;
}

/** Bolt's published balance with its paths folded in. */
export function applyBoltPaths(state: GameState, raw: BoltBalance): BoltBalance {
  if (!spellMastery(state, 'lightning').paths.length && !glyphPower(state, 'lightning', 'reach')) return raw;
  const mods = combinedPathMods(state, 'lightning');
  const value: BoltBalance = {
    ...raw,
    manaCost: cost(raw.manaCost, mods),
    cooldownTicks: positive(scale(raw.cooldownTicks, mods.cooldownBps)),
    rangePx: Math.max(0, scale(raw.rangePx, mods.rangeBps)),
    speedPxPerSecond: positive(scale(raw.speedPxPerSecond, mods.speedBps)),
    damageMultiplierBpsByTarget: Object.fromEntries(Object.entries(raw.damageMultiplierBpsByTarget)
      .map(([target, bps]) => [target, Math.max(0, scale(bps, mods.damageBps))])) as BoltBalance['damageMultiplierBpsByTarget'],
  };
  return value;
}

/** Meteors per cast (Shower calls three). */
export function meteorCount(state: GameState): number {
  return Math.max(1, combinedPathMods(state, 'meteor').meteorCount);
}
/** HP Flame Nova returns per enemy it touches (Phoenix). */
export function novaHealPerHit(state: GameState): number {
  return Math.max(0, combinedPathMods(state, 'flame-nova').healPerHit);
}
/** HP raising the Shield returns (Mending). */
export function shieldHealOnCast(state: GameState): number {
  return Math.max(0, combinedPathMods(state, 'shield').healOnCast);
}

/* -------------------------------------------------------------------------- */
/* Glyphs and signatures (Phase 3b)                                            */
/* -------------------------------------------------------------------------- */

/** Glyph slots open one per rank-up: 0 at Rank I, 1 at Rank II, 2 at Rank III. */
export function glyphSlots(state: GameState, spell: MasterySpellId): number {
  return spellRank(state, spell);
}
/** Glyphs act from the spell's modifier slots (spell-modifiers-plan.md); only slots its rank has opened count. */
export function spellGlyphs(state: GameState, spell: MasterySpellId): readonly GlyphId[] {
  return (spellMastery(state, spell).modifiers ?? []).slice(0, spellRank(state, spell)).filter((id): id is GlyphId => isGlyphId(id));
}
export function hasGlyph(state: GameState, spell: string, glyph: GlyphId): boolean {
  return isMasterySpell(spell) && spellGlyphs(state, spell).includes(glyph);
}
/**
 * How strongly a glyph acts on a spell: 'full' when socketed, 'echo' when the
 * spell's signature colour carries it (and the echo can act on that spell),
 * null otherwise. A socketed glyph replaces its echo.
 */
/** Live glyph numbers and costs (Admin → Global Values → Glyphs). */
export function glyphBalance(state: GameState): GlyphBalance {
  return state.gameBalance.glyphs ?? createDefaultGlyphBalance();
}
export function glyphPower(state: GameState, spell: string, glyph: GlyphId): 'full' | 'echo' | null {
  if (hasGlyph(state, spell, glyph)) return 'full';
  if (!isMasterySpell(spell)) return null;
  const tint = spellMastery(state, spell).tint;
  return tint && SIGNATURE_TINTS[tint].echo === glyph && ECHO_FITS[glyph].includes(spell) ? 'echo' : null;
}
/** Quiet: whether a hit on this creature leaves it calm (always with the glyph, only far away with Frost's echo). */
export function leavesCreatureCalm(state: GameState, spell: string, creature: { x: number; y: number }): boolean {
  const power = glyphPower(state, spell, 'quiet');
  if (power !== 'echo') return power === 'full';
  const dx = creature.x - state.player.x, dy = creature.y - state.player.y, reach = glyphBalance(state).quiet.echoMinTiles * TILE_SIZE;
  return dx * dx + dy * dy > reach * reach;
}
/** The spell's colour: its signature tint, or the colour it ships with. */
export function spellTint(state: GameState, spell: MasterySpellId, shipped: number): number {
  const tint = spellMastery(state, spell).tint;
  return tint ? SIGNATURE_TINTS[tint].color : shipped;
}
/** The player's name for a spell, or null when they kept the book name. */
export function spellCustomName(state: GameState, spell: string): string | null {
  return isMasterySpell(spell) ? spellMastery(state, spell).name ?? null : null;
}

/** Siphon glyph: mana back for a defeat, never past max MP. */
export function siphonMana(state: GameState, spell: string): void {
  const power = glyphPower(state, spell, 'siphon');
  if (!power || state.pendingRespawn) return;
  state.player.mana = Math.min(state.player.maxMana, state.player.mana + (power === 'full' ? glyphBalance(state).siphon.manaPerDefeat : glyphBalance(state).siphon.echoManaPerDefeat));
}

/** Heal the caster, never past max HP. */
export function healCaster(state: GameState, amount: number): void {
  if (amount <= 0 || state.pendingRespawn) return;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + Math.floor(amount));
}
