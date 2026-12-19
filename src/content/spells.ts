import { TILE_SIZE } from '../config/platform';
import type { EditableAreaSpellBalance, EditableSpellBalance } from '../simulation/state';

/**
 * Area spells (magic-and-tools-plan.md, Phase 1). Each row is pure data; the
 * shared resolver in simulation/spellAreas.ts reads it by shape. Every number
 * is an integer — pixels, ticks, whole HP — so saved state stays canonical.
 *
 * Damage is `base + magic bonus × bonusScale`, where the magic bonus is the
 * same Magic stat + gear + staff figure Bolt uses.
 */
export type AreaSpellId = 'chain-lightning' | 'flame-nova' | 'meteor';
export type SpellShape = 'chain' | 'self' | 'ground';

export interface AreaSpellDefinition {
  readonly id: AreaSpellId;
  readonly shape: SpellShape;
  readonly manaCost: number;
  readonly cooldownTicks: number;
  /** How far the cast reaches: first chain target, or the ground point. */
  readonly rangePx: number;
  /** Blast radius for self and ground spells; hop distance for chains. */
  readonly radiusPx: number;
  readonly baseDamage: number;
  readonly bonusScale: number;
  /** Most bodies one cast can touch, so a crowded raid stays cheap. */
  readonly maxTargets: number;
  /** Ground spells: telegraph ticks between the cast and the impact. */
  readonly delayTicks?: number;
  /** Chains: each hop deals this share of the previous hop, in basis points. */
  readonly hopFalloffBps?: number;
  /** Burning: HP per pulse, one pulse every SPELL_BURN_PULSE_TICKS. */
  readonly burn?: { readonly damage: number; readonly pulses: number };
  readonly stunTicks?: number;
}

/** Every burn pulses on the same half-second beat. */
export const SPELL_BURN_PULSE_TICKS = 30;

export const AREA_SPELLS: Readonly<Record<AreaSpellId, AreaSpellDefinition>> = {
  'chain-lightning': {
    id: 'chain-lightning', shape: 'chain', manaCost: 6, cooldownTicks: 40,
    rangePx: TILE_SIZE * 5, radiusPx: TILE_SIZE * 3, baseDamage: 4, bonusScale: 1,
    maxTargets: 4, hopFalloffBps: 7_500, stunTicks: 30,
  },
  'flame-nova': {
    id: 'flame-nova', shape: 'self', manaCost: 10, cooldownTicks: 90,
    rangePx: 0, radiusPx: TILE_SIZE * 2, baseDamage: 14, bonusScale: 1,
    maxTargets: 8, burn: { damage: 2, pulses: 4 },
  },
  meteor: {
    id: 'meteor', shape: 'ground', manaCost: 15, cooldownTicks: 120,
    rangePx: TILE_SIZE * 8, radiusPx: Math.round(TILE_SIZE * 1.5), baseDamage: 35, bonusScale: 2,
    maxTargets: 8, delayTicks: 60, burn: { damage: 3, pulses: 3 },
  },
};

/**
 * The shipped numbers for every spell but Bolt, as the editable balance block
 * (Admin → Global Values → Spells). AREA_SPELLS above stays the default and the
 * source of each spell's shape; play reads the balance through
 * `areaSpellDefinition` in simulation/spellAreas.ts.
 */
export function createDefaultSpellBalance(): EditableSpellBalance {
  const area = (spell: AreaSpellDefinition): EditableAreaSpellBalance => ({
    manaCost: spell.manaCost, cooldownTicks: spell.cooldownTicks, rangePx: spell.rangePx, radiusPx: spell.radiusPx,
    baseDamage: spell.baseDamage, bonusScaleBps: spell.bonusScale * 10_000, maxTargets: spell.maxTargets,
    delayTicks: spell.delayTicks ?? 0, hopFalloffBps: spell.hopFalloffBps ?? 10_000,
    burnDamage: spell.burn?.damage ?? 0, burnPulses: spell.burn?.pulses ?? 0, stunTicks: spell.stunTicks ?? 0,
  });
  return {
    fireball: { cooldownTicks: 60, rangePx: TILE_SIZE * 3, speedPxPerSecond: TILE_SIZE * 30, damagePerManaBps: 10_000, enemyDamageBps: 20_000 },
    levitation: { manaPerSecond: 5, liftMilliblocks: 1800, cooldownTicks: 30 },
    shield: { manaCost: 10, durationTicks: 300, cooldownTicks: 30 },
    area: {
      'chain-lightning': area(AREA_SPELLS['chain-lightning']),
      'flame-nova': area(AREA_SPELLS['flame-nova']),
      meteor: area(AREA_SPELLS.meteor),
    },
  };
}

/**
 * Gale, the Air Temple's reward (elemental-temples-plan.md): a short wind-dash
 * in the aimed direction. It carries the player over gaps, straight through
 * wind walls and wind vents, and stops at stone. 80 px over 15 ticks is five
 * tiles in a quarter second.
 */
export const GALE = { manaCost: 15, distancePx: 80, ticks: 15, cooldownTicks: 30 } as const;

export const AREA_SPELL_IDS: readonly AreaSpellId[] = ['chain-lightning', 'flame-nova', 'meteor'];

export function isAreaSpell(id: string): id is AreaSpellId {
  return Object.prototype.hasOwnProperty.call(AREA_SPELLS, id);
}

/** Burn and stun stay on screen by colour; ember for fire, arcane teal for lightning. */
export const SPELL_COLORS: Readonly<Record<AreaSpellId, number>> = {
  'chain-lightning': 0x6ff3dc,
  'flame-nova': 0xff8a3d,
  meteor: 0xff6a2a,
};

export const CAST_COLORS = {
  ...SPELL_COLORS, lightning: 0xb8edff, fireball: 0xff7518, shield: 0x8fcfff,
  levitation: 0xcfe8ff, gale: 0xb2f7e6,
} as const;

/**
 * Spell scrolls (magic-and-tools-plan.md, Phase 3): found paper that rides the
 * carried-blueprint pipeline (bag slot, raider heat, ground drops, death
 * cache) and teaches its spell when studied at a workbench. Only the spells
 * with no temple or teacher-only source have one.
 */
export type SpellScrollId = 'chain-lightning-scroll' | 'flame-nova-scroll' | 'meteor-scroll';
export const SPELL_SCROLL_IDS: readonly SpellScrollId[] = ['chain-lightning-scroll', 'flame-nova-scroll', 'meteor-scroll'];
export const SCROLL_SPELL: Readonly<Record<SpellScrollId, AreaSpellId>> = {
  'chain-lightning-scroll': 'chain-lightning', 'flame-nova-scroll': 'flame-nova', 'meteor-scroll': 'meteor',
};
/** Spell id → its scroll, for the spells that have one. */
export const SPELL_SCROLL_FOR: Readonly<Record<string, SpellScrollId | undefined>> = {
  'chain-lightning': 'chain-lightning-scroll', 'flame-nova': 'flame-nova-scroll', meteor: 'meteor-scroll',
};
export function isSpellScrollId(id: string): id is SpellScrollId {
  return Object.prototype.hasOwnProperty.call(SCROLL_SPELL, id);
}
