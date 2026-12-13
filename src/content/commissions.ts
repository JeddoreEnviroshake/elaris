import type { SalvageId } from '../simulation/state';

/**
 * Commissions: go-there errands taken from a board and reported back to one
 * (outlands-and-bases-plan.md, Phase 3, revised in 3.0).
 *
 * Every number here is a whole-number starting value. The board offers three
 * commissions per refill; slot 0 is always Recover, slot 1 Cull, slot 2 swaps
 * between Deliver and Survey each refill, so the list reads the same way every
 * time and only the destinations change.
 */
export type CommissionType = 'recover' | 'cull' | 'deliver' | 'survey';

export const COMMISSION_TYPES: readonly CommissionType[] = ['recover', 'cull', 'deliver', 'survey'];

export const COMMISSION_SLOTS = 3;

export const COMMISSION_TYPE_LABELS: Readonly<Record<CommissionType, string>> = {
  recover: 'Recover',
  cull: 'Cull',
  deliver: 'Deliver',
  survey: 'Survey',
};

/** Standing needed for tiers 1..4. Tier 0 is a new face at the board. */
export const STANDING_TIER_THRESHOLDS: readonly number[] = [5, 15, 30, 50];

/** Commissions may name areas up to this ring above the current tier. */
export const COMMISSION_RING_ALLOWANCE = 1;

/** Coin reward before ring scaling: base + perRing × ring. */
export const COMMISSION_COINS: Readonly<Record<CommissionType, { readonly base: number; readonly perRing: number }>> = {
  recover: { base: 40, perRing: 30 },
  cull: { base: 30, perRing: 20 },
  deliver: { base: 35, perRing: 15 },
  survey: { base: 20, perRing: 15 },
};

/** Salvage paid on top of coins, scaled by ring. Deliver pays coins only. */
export const COMMISSION_SALVAGE_REWARD: Readonly<Record<CommissionType, { readonly resource: SalvageId; readonly perRing: number } | null>> = {
  recover: { resource: 'clockwork', perRing: 1 },
  cull: { resource: 'scrap-iron', perRing: 3 },
  deliver: null,
  survey: { resource: 'lens', perRing: 1 },
};

/** Hostiles to defeat in the named area: base + ring. */
export const CULL_BASE_TARGET = 4;

/** What Deliver may ask for, and how many per ring. */
export const DELIVER_ASKS: ReadonlyArray<{ readonly resource: SalvageId; readonly perRing: number }> = [
  { resource: 'scrap-iron', perRing: 6 },
  { resource: 'clockwork', perRing: 2 },
  { resource: 'lens', perRing: 1 },
  { resource: 'arcane-dust', perRing: 2 },
];

/** Survey completes on arrival this close to the site's anchor (its banner). */
export const SURVEY_RADIUS_TILES = 2;

/** Standing tier at which coin rewards rise by half. */
export const STANDING_BONUS_TIER = 4;
export const STANDING_BONUS_COIN_PCT = 50;

/** Bram's tavern board holds this many active commissions. A War Table holds 1–3 by level. */
export const TAVERN_COMMISSION_LIMIT = 1;
/** Wren's guild board at Fallowmere holds more at once. */
export const GUILD_COMMISSION_LIMIT = 3;
