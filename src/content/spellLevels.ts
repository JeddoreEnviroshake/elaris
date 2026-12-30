/**
 * Spell levels (spell-modifiers-plan.md, "Spell levels"): every spell earns its
 * own XP and climbs from level 1 to 10.
 *
 * Damage spells earn XP from the HP they take off real enemies plus a bonus for
 * each defeat; Shield from being raised in combat, Levitation from time aloft.
 * A level raises the spell's base damage (or Shield's time, or Levitation's
 * height) and levels 3 and 6 open a modifier slot. A level never changes MP.
 */

export const SPELL_MAX_LEVEL = 10;
/** Total XP at which each level starts; index 0 is level 1. */
export const SPELL_LEVEL_XP: readonly number[] = [0, 100, 300, 650, 1_150, 1_800, 2_700, 3_900, 5_400, 7_500];
/** XP stops counting here, so the saved number stays small. */
export const SPELL_MAX_XP = SPELL_LEVEL_XP[SPELL_MAX_LEVEL - 1]!;
/** The levels that open the second and third modifier slots. */
export const SPELL_SLOT_LEVELS: readonly [number, number] = [3, 6];

/** Admin → Global Values → Spell levels. Shares are basis points per level past the first. */
export interface SpellLevelBalance {
  damagePerLevelBps: number;
  shieldPerLevelBps: number;
  liftPerLevelBps: number;
  /** XP for each HP taken off an enemy, in basis points (10,000 = 1 XP per HP). */
  xpPerDamageBps: number;
  xpPerDefeat: number;
  xpPerShield: number;
  xpPerSecondAloft: number;
}
export function createDefaultSpellLevelBalance(): SpellLevelBalance {
  return { damagePerLevelBps: 1_000, shieldPerLevelBps: 500, liftPerLevelBps: 300,
    xpPerDamageBps: 10_000, xpPerDefeat: 10, xpPerShield: 25, xpPerSecondAloft: 5 };
}
export const SPELL_LEVEL_BALANCE_KEYS = Object.keys(createDefaultSpellLevelBalance()) as (keyof SpellLevelBalance)[];

export function levelForXp(xp: number): number {
  let level = 1;
  while (level < SPELL_MAX_LEVEL && xp >= SPELL_LEVEL_XP[level]!) level++;
  return level;
}
/** One slot to start with, then one more at each of SPELL_SLOT_LEVELS. */
export function slotsAtLevel(level: number): number {
  return 1 + SPELL_SLOT_LEVELS.filter(needed => level >= needed).length;
}
/** The level that opens a slot, counting slots from 0. */
export function levelForSlot(slot: number): number {
  return slot <= 0 ? 1 : SPELL_SLOT_LEVELS[Math.min(slot, SPELL_SLOT_LEVELS.length) - 1]!;
}

/**
 * Saves before 152 counted uses toward three ranks. Rank II becomes level 3 and
 * Rank III level 6, and progress toward the next rank keeps its share, so
 * nobody loses a slot or their headway.
 */
export function xpFromRankUses(uses: number, [second, third]: readonly [number, number]): number {
  const [two, three] = SPELL_SLOT_LEVELS.map(level => SPELL_LEVEL_XP[level - 1]!) as [number, number];
  if (uses >= third) return three;
  if (uses >= second) return two + Math.floor((uses - second) * (three - two) / (third - second));
  return Math.floor(Math.max(0, uses) * two / second);
}
