import { TILE_SIZE } from '../config/platform';
import type { SpellModifierId } from './spellModifiers';

/**
 * Runes (runes-plan.md). A magic slot (keys 6-9) holds one spell and up to
 * three runes; each rune changes what that slot's casts do. Damage and use of
 * any spell fills one magic bar, and every time it fills the player unlocks a
 * rune of their choice. A rune then earns its own XP from the casts it is in,
 * and its effect grows with every level.
 *
 * A rune never changes a spell's MP. Every number is an integer: ticks, whole
 * pixels, basis points.
 */
export const RUNE_IDS = [
  'damage', 'speed', 'range', 'multishot', 'double-shot', 'ricochet', 'piercing', 'stun', 'knockback', 'gravity', 'leech',
] as const;
export type RuneId = typeof RUNE_IDS[number];

/** Magic slots on the hotbar, keys 6-9. */
export const MAGIC_SLOTS = 4;
export const RUNES_PER_SLOT = 3;
export const RUNE_MAX_LEVEL = 5;
/** Total XP at which each rune level starts; index 0 is level 1. */
export const RUNE_LEVEL_XP: readonly number[] = [0, 200, 600, 1_400, 3_000];
export const RUNE_MAX_XP = RUNE_LEVEL_XP[RUNE_MAX_LEVEL - 1]!;
/** Total magic XP at which each rune choice is earned; one for every rune. */
export const RUNE_CHOICE_XP: readonly number[] = [50, 150, 350, 650, 1_050, 1_600, 2_300, 3_200, 4_300, 5_600, 7_200];
export const MAGIC_BAR_MAX_XP = RUNE_CHOICE_XP[RUNE_CHOICE_XP.length - 1]!;

export function runeLevelForXp(xp: number): number {
  let level = 1;
  while (level < RUNE_MAX_LEVEL && xp >= RUNE_LEVEL_XP[level]!) level++;
  return level;
}
/** Rune choices this much magic XP has earned in all. */
export function runeChoicesForXp(xp: number): number {
  return RUNE_CHOICE_XP.filter(needed => xp >= needed).length;
}
export function isRuneId(id: unknown): id is RuneId {
  return typeof id === 'string' && (RUNE_IDS as readonly string[]).includes(id);
}

export type RuneSpell = 'lightning' | 'fireball' | 'flame-nova' | 'meteor' | 'shield' | 'levitation';
const PROJECTILES: readonly RuneSpell[] = ['lightning', 'fireball'];
const DAMAGE: readonly RuneSpell[] = ['lightning', 'fireball', 'flame-nova', 'meteor'];

export interface RuneDefinition {
  readonly icon: string;
  readonly label: string;
  /** What it does, in a few words, before any numbers. */
  readonly tagline: string;
  readonly fits: readonly RuneSpell[];
}
export const RUNES: Readonly<Record<RuneId, RuneDefinition>> = {
  damage: { icon: '⚔', label: 'Damage', tagline: 'Hits harder', fits: DAMAGE },
  speed: { icon: '⏱', label: 'Speed', tagline: 'Ready again sooner', fits: [...DAMAGE, 'shield', 'levitation'] },
  range: { icon: '🎯', label: 'Range', tagline: 'Reaches farther', fits: DAMAGE },
  multishot: { icon: '🔱', label: 'Multishot', tagline: 'Extra shots in a fan', fits: [...PROJECTILES, 'meteor'] },
  'double-shot': { icon: '⏸', label: 'Double Shot', tagline: 'Fires again a moment later', fits: PROJECTILES },
  ricochet: { icon: '🔀', label: 'Ricochet', tagline: 'Jumps between enemies', fits: PROJECTILES },
  piercing: { icon: '🏹', label: 'Piercing', tagline: 'Passes through enemies', fits: PROJECTILES },
  stun: { icon: '💫', label: 'Stun', tagline: 'Stops enemies', fits: DAMAGE },
  knockback: { icon: '💨', label: 'Knockback', tagline: 'Throws enemies back', fits: DAMAGE },
  gravity: { icon: '🧲', label: 'Gravity', tagline: 'Pulls enemies in', fits: DAMAGE },
  leech: { icon: '🩸', label: 'Leech', tagline: 'Steals HP', fits: DAMAGE },
};
export function runeFits(rune: RuneId, spell: string): boolean {
  return (RUNES[rune].fits as readonly string[]).includes(spell);
}

/** Admin → Global Values → Runes. Every "per level" number counts from level 1. */
export const RUNE_NUMBERS = {
  damage: { perLevelBps: 1_500 },
  speed: { perLevelBps: 800 },
  range: { perLevelBps: 1_200 },
  /** The first shot keeps its full damage; `damageBps` is each extra shot's share. */
  multishot: { shotsPerLevel: 1, spreadDegrees: 7, damageBps: 5_000 },
  /** One more shot after `delayTicks`; levels raise its share of the hit from `damageBps`. */
  'double-shot': { delayTicks: 12, damageBps: 4_000, perLevelBps: 1_500 },
  ricochet: { jumpsPerLevel: 1, seekPx: TILE_SIZE * 6 },
  piercing: { enemiesPerLevel: 1 },
  stun: { ticksPerLevel: 18 },
  knockback: { pxPerLevel: TILE_SIZE },
  gravity: { pxPerLevel: TILE_SIZE, radiusPx: Math.round(TILE_SIZE * 2.5) },
  /** `maxBodies`: how many enemies one shot or blast can heal from. */
  leech: { hpPerLevel: 1, maxBodies: 3 },
} as const;
export type RuneBalance = { [K in RuneId]: { -readonly [P in keyof (typeof RUNE_NUMBERS)[K]]: number } };
export function createDefaultRuneBalance(): RuneBalance {
  return Object.fromEntries(RUNE_IDS.map(id => [id, { ...RUNE_NUMBERS[id] }])) as unknown as RuneBalance;
}

const tiles = (px: number): string => `${+(px / TILE_SIZE).toFixed(1)} tile${px === TILE_SIZE ? '' : 's'}`;
const percent = (bps: number): string => `${+(bps / 100).toFixed(1)}%`;
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The second shot's share of the first one's damage. */
export const doubleShotBps = (N: RuneBalance, level: number): number => N['double-shot'].damageBps + (level - 1) * N['double-shot'].perLevelBps;

/** What a rune does at a level, with the live numbers. */
export function runeSummary(N: RuneBalance, id: RuneId, level: number): string {
  switch (id) {
    case 'damage': return `+${percent(level * N.damage.perLevelBps)} damage`;
    case 'speed': return `${percent(Math.min(9_000, level * N.speed.perLevelBps))} shorter cooldown`;
    case 'range': return `+${percent(level * N.range.perLevelBps)} range`;
    case 'multishot': return `${plural(level * N.multishot.shotsPerLevel, 'extra shot')} in a fan, ${percent(N.multishot.damageBps)} damage each`;
    case 'double-shot': return `Fires again ${+(N['double-shot'].delayTicks / 60).toFixed(2)} s later, ${percent(doubleShotBps(N, level))} damage`;
    case 'ricochet': return `Jumps to ${plural(level * N.ricochet.jumpsPerLevel, 'more target')}`;
    case 'piercing': return `Passes through ${level * N.piercing.enemiesPerLevel === 1 ? '1 enemy' : `${level * N.piercing.enemiesPerLevel} enemies`}`;
    case 'stun': return `Stuns for ${+(level * N.stun.ticksPerLevel / 60).toFixed(2)} s, not the same enemy twice in 3 s`;
    case 'knockback': return `Throws enemies ${tiles(level * N.knockback.pxPerLevel)} back`;
    case 'gravity': return `Pulls enemies within ${tiles(N.gravity.radiusPx)} up to ${tiles(level * N.gravity.pxPerLevel)} in`;
    case 'leech': return `Heals ${level * N.leech.hpPerLevel} HP per hit, up to ${plural(N.leech.maxBodies, 'hit')} a cast`;
  }
}

/** "Damage II". */
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'] as const;
export const runeName = (id: RuneId, level: number): string => `${RUNES[id].label} ${ROMAN[level] ?? level}`;

/**
 * The older modifiers (spellModifiers.ts), their pages and glyph recipes,
 * Masterworks, the Grimoire and wands are switched off: nothing teaches, drops
 * or shows them. Their engine and tests stay, so any of them can come back as
 * a rune.
 */
export const OLD_MODIFIERS_ENABLED = false;

/** Learned modifiers that live on as a rune when an older save loads. The rest become free rune choices. */
export const MODIFIER_TO_RUNE: Readonly<Partial<Record<SpellModifierId, RuneId>>> = {
  rapid: 'speed', reach: 'range', fork: 'multishot', chain: 'ricochet', ricochet: 'ricochet', pierce: 'piercing',
  stun: 'stun', knockback: 'knockback', siphon: 'leech',
};
