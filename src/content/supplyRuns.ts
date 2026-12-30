import type { ResourceId } from '../simulation/state';

/**
 * Repeatable supply runs: carts lost on the roads beyond Elaris. The Supply
 * Run page of the Journal offers one per distance band; the farther the cart,
 * the better its cargo. Cargo is paid at the cart, so there is no trip back to
 * a board (that is what commissions are for).
 */
export type SupplyBandId = 'near' | 'far' | 'distant';

export interface SupplyBand {
  readonly id: SupplyBandId;
  readonly label: string;
  /** Regions from Elaris: 1 is next door, 3 is the edge of the map. */
  readonly ring: number;
  /** Carts recovered before this distance is offered. */
  readonly unlockAt: number;
  readonly coins: number;
  readonly cargo: ReadonlyArray<readonly [ResourceId, number]>;
}

export const SUPPLY_BANDS: readonly SupplyBand[] = [
  { id: 'near', label: 'Near', ring: 1, unlockAt: 0, coins: 40, cargo: [['wood', 12], ['fiber', 12], ['berry', 6]] },
  { id: 'far', label: 'Far', ring: 2, unlockAt: 2, coins: 80, cargo: [['stone', 12], ['iron-ore', 8], ['arrow', 12], ['scrap-iron', 4]] },
  { id: 'distant', label: 'Distant', ring: 3, unlockAt: 5, coins: 130, cargo: [['iron-ingot', 6], ['clockwork', 2], ['lens', 1], ['draft-parchment', 2]] },
];

export const supplyBand = (id: SupplyBandId): SupplyBand => SUPPLY_BANDS.find((band) => band.id === id)!;

/** Minutes of play before word of new carts arrives, after a cart is recovered or given up. */
export const SUPPLY_RUN_WAIT_MINUTES = 5;

/** The quest that stands for the run under way, so it can be tracked like any other. */
export const SUPPLY_RUN_QUEST_ID = 'supply-run-active';
