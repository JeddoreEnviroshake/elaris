import type { ResourceId, ToolDefinitionId } from '../simulation/state';
import type { PotionId } from './townSupplies';
import type { NpcService } from './npcs';

/**
 * What each Elaris resident sells after the rework (shared-elaris-plan.md,
 * Phase 3). The advanced tiers of each craft move to that resident's district.
 */

/** Mara's counter: tools up to and including stone. Iron and finer are Cinderpost's. */
export const MARA_TOOL_STOCK: readonly ToolDefinitionId[] = [
  'wooden-axe', 'wooden-pick', 'wooden-sickle', 'wooden-sword',
  'stone-axe', 'stone-pick', 'stone-sickle', 'stone-sword',
];
/** Mara sells a tool for this multiple of its materials' market value. */
export const SMITH_TOOL_MARKUP = 3;
/** And buys one back, at full durability, for this share of her price (basis points). */
export const SMITH_TOOL_BUYBACK_BPS = 2_500;
export const SMITH_TOOL_MIN_PRICE = 20;

/** Garrick's counter: the common armour pieces. Uncommon is Ironwatch's; rare stays field loot. */
export const GARRICK_ARMOUR_PRICE = 150;

/** Bulk goods sold at `RESTOCK_MARKUP` times their buying price, by counter. */
export const TOWN_RESOURCE_STOCK: Readonly<Partial<Record<NpcService, readonly ResourceId[]>>> = {
  market: ['wood', 'stone', 'fiber', 'iron-ore'],
  farm: ['taming-snare', 'reinforced-snare'],
};

/** Each core counter's ordinary potion. */
export const TOWN_POTION_STOCK: Readonly<Partial<Record<NpcService, PotionId>>> = {
  church: 'minor-stamina-potion',
  armoury: 'minor-health-potion',
  'magic-shop': 'minor-mana-potion',
};

export const LYRA_ELEMENTAL_POTION = 'greater-mana-potion';
export const LYRA_ELEMENTAL_MATERIALS = ['arcane-dust', 'lens'] as const satisfies readonly ResourceId[];

/** Kael: companion drills. Each session adds bond XP; the price climbs with the bond. */
export const KAEL_DRILL_COST_PER_BOND_LEVEL = 60;
export const KAEL_DRILL_BOND_XP = 3;

/** Kael: unlearning returns one attribute point to spend again. The fee climbs per use. */
export const KAEL_UNLEARN_BASE_COST = 150;

export interface KaelTrialDefinition {
  readonly tier: 1 | 2 | 3;
  readonly name: string;
  readonly raiders: number;
  readonly minLevel: number;
  readonly fee: number;
  readonly reward: number;
}

/**
 * Kael's trials: defeat raiders anywhere before the deadline, then report. The
 * first win each day also pays an Elarium. (The arena-ring wave version in
 * the plan is a later step; this one uses the raids the world already has.)
 */
export const KAEL_TRIALS: readonly KaelTrialDefinition[] = [
  { tier: 1, name: 'Novice trial', raiders: 3, minLevel: 1, fee: 20, reward: 90 },
  { tier: 2, name: 'Adept trial', raiders: 6, minLevel: 8, fee: 40, reward: 220 },
  { tier: 3, name: 'Champion trial', raiders: 10, minLevel: 15, fee: 80, reward: 480 },
];
/** Days (survival cycles in single player) a trial stays open after it is accepted. */
export const KAEL_TRIAL_DAYS = 2;

/** Stillwater's Beacon Blessing (Maelis) and Verdant Reach's saddlebags (Hollis). */
export const BEACON_BLESSING_COST = 150;
export const SADDLEBAG_MAX_RANK = 3;
export const SADDLEBAG_BONUS_PERCENT = 25;
export function saddlebagCost(rank: number): number { return 250 * (rank + 1); }

export interface TownServicesState {
  /** The tick from which a potion may be drunk again. */
  potionReadyTick: number;
  /** Points unlearned at Kael's, which prices the next one. */
  unlearned: number;
  /** Lifetime raider defeats; trials count from a baseline. */
  raidersDefeated: number;
  trial: { tier: 1 | 2 | 3; baseline: number; deadlineDay: number } | null;
  /** The day a trial last paid its Elarium. */
  trialCornerstoneDay: number | null;
  trialsWon: number;
  /** Beacon Blessings bought at Stillwater and not yet spent; each doubles the next death cache's time. */
  beaconBlessings: number;
  /** Saddlebag ranks fitted at Verdant Reach; each raises every expedition's carry budget. */
  saddlebagRanks: number;
}

export function createTownServicesState(): TownServicesState {
  return { potionReadyTick: 0, unlearned: 0, raidersDefeated: 0, trial: null, trialCornerstoneDay: null, trialsWon: 0,
    beaconBlessings: 0, saddlebagRanks: 0 };
}
