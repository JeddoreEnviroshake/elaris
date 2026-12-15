import { CORE_MODIFIER_IDS, modifierDefinition, type CoreModifierId } from './spellModifiers';

/**
 * Wands (spell-modifiers-plan.md, Phase 6): what they can hold and their
 * shipped numbers. Finding, drawing and casting them is simulation/wands.ts.
 *
 * Never Fireball (the temples are tuned round earning it) and never Carry (it
 * needs the rune bar).
 */
export const WAND_SPELLS = ['lightning', 'flame-nova', 'meteor'] as const;
export type WandSpell = typeof WAND_SPELLS[number];

/** A wand on the belt: a spell, two modifiers and the casts it has left. */
export interface SpellWand { id: string; spell: WandSpell; modifiers: CoreModifierId[]; charges: number }

/** Wands the belt holds. They take no Bag space and survive a defeat. */
export const MAX_WANDS = 3;
export const WAND_MODIFIER_COUNT = 2;

/** Modifiers a wand of this spell can hold. */
export function wandModifiers(spell: WandSpell): CoreModifierId[] {
  return CORE_MODIFIER_IDS.filter(id => id !== 'carry' && modifierDefinition(id).fits.includes(spell));
}

/** Admin → Global Values → Wands. */
export interface WandBalance {
  lightningCharges: number;
  novaCharges: number;
  meteorCharges: number;
  /** Chance a strongbox or a storm cache holds one, basis points. */
  strongboxBps: number;
  stormCacheBps: number;
  /** Raiders defeated per wand, jittered like a blueprint counter; 0 switches it off. */
  raiderTarget: number;
  /** Arcane Dust for breaking one, or for finding one with a full belt. */
  dust: number;
}
export function createDefaultWandBalance(): WandBalance {
  return { lightningCharges: 20, novaCharges: 12, meteorCharges: 8, strongboxBps: 2_500, stormCacheBps: 3_500, raiderTarget: 25, dust: 3 };
}
export const WAND_BALANCE_KEYS = Object.keys(createDefaultWandBalance()) as (keyof WandBalance)[];
/** Charges must stay above 0; the rest may be 0. */
export const WAND_CHARGE_KEYS = ['lightningCharges', 'novaCharges', 'meteorCharges'] as const;
/** The most charges a saved wand may hold. */
export const MAX_WAND_CHARGES = 999;
