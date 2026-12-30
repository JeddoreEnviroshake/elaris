import type { GameState } from './state';

/**
 * Hollow Heat (heat-and-vaults-plan.md).
 *
 * Every area remembers how much the player has stirred it up. Searching and
 * killing there warms it; it cools on its own. Nothing ticks: a record stores
 * the heat at the tick it last changed, and the current value is derived from
 * the elapsed time, so an area left behind costs nothing per frame.
 */

export const MAX_HEAT = 100;
/** Lower bounds of tiers 1, 2 and 3. */
export const HEAT_TIER_THRESHOLDS = [25, 50, 75] as const;
export type HeatTier = 0 | 1 | 2 | 3;
export const HEAT_TIER_NAMES: Readonly<Record<HeatTier, string>> = {
  0: 'Quiet',
  1: 'Stirred',
  2: 'Hunted',
  3: 'Lieutenant',
};

/** Whether an area can take heat at all: never Elaris, never a temple interior. */
export function areaTakesHeat(state: GameState, areaKey: string): boolean {
  if (areaKey === '0,0') return false;
  if (state.templeInstance && areaKey === state.currentArea.key) return false;
  return /^-?\d+,-?\d+$/.test(areaKey);
}

/** Heat of an area right now, after cooling. */
export function currentHeat(state: GameState, areaKey = state.currentArea.key): number {
  const record = state.regionHeat[areaKey];
  if (!record) return 0;
  const perPoint = Math.max(1, Math.floor(state.gameBalance.outlands.heatDecayTicksPerPoint));
  const cooled = Math.floor(Math.max(0, state.tick - record.atTick) / perPoint);
  return Math.max(0, record.heat - cooled);
}

export function heatTierFor(heat: number): HeatTier {
  if (heat >= HEAT_TIER_THRESHOLDS[2]) return 3;
  if (heat >= HEAT_TIER_THRESHOLDS[1]) return 2;
  if (heat >= HEAT_TIER_THRESHOLDS[0]) return 1;
  return 0;
}

export function currentHeatTier(state: GameState, areaKey = state.currentArea.key): HeatTier {
  return areaTakesHeat(state, areaKey) ? heatTierFor(currentHeat(state, areaKey)) : 0;
}

/**
 * Change an area's heat by `delta` (negative cools it). The record is rebased
 * on the current tick so the partial point already cooled is not lost twice.
 * A record that reaches zero is deleted, keeping the map sparse.
 */
export function addHeat(state: GameState, delta: number, areaKey = state.currentArea.key): number {
  if (!areaTakesHeat(state, areaKey)) return 0;
  const amount = Math.trunc(delta);
  const before = currentHeat(state, areaKey);
  if (amount === 0) return before;
  const after = Math.max(0, Math.min(MAX_HEAT, before + amount));
  if (after === 0) delete state.regionHeat[areaKey];
  else state.regionHeat[areaKey] = { heat: after, atTick: state.tick };
  return after;
}

/** Ticks until the area drops below its current tier, for the HUD. 0 when Quiet. */
export function ticksUntilTierCools(state: GameState, areaKey = state.currentArea.key): number {
  const heat = currentHeat(state, areaKey);
  const tier = heatTierFor(heat);
  if (tier === 0) return 0;
  const floor = HEAT_TIER_THRESHOLDS[tier - 1]!;
  const perPoint = Math.max(1, Math.floor(state.gameBalance.outlands.heatDecayTicksPerPoint));
  const record = state.regionHeat[areaKey]!;
  const intoPoint = Math.max(0, state.tick - record.atTick) % perPoint;
  return (heat - floor + 1) * perPoint - intoPoint;
}

/** Extra guard levels at this tier. */
export function heatGuardLevelBonus(tier: HeatTier): number {
  return tier;
}

/** Extra roamers allowed in the area at this tier. */
export function heatRoamerBonus(tier: HeatTier): number {
  return tier;
}

/** Extra uncommon loot picks per container at this tier. */
export function heatLootBonusPicks(tier: HeatTier): number {
  return Math.max(0, tier - 1);
}

/** Drop sparse records that have fully cooled, so saves do not grow forever. */
export function pruneCooledHeat(state: GameState): boolean {
  let changed = false;
  for (const key of Object.keys(state.regionHeat)) {
    if (currentHeat(state, key) === 0) {
      delete state.regionHeat[key];
      changed = true;
    }
  }
  return changed;
}
