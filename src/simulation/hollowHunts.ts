import { bagItemLabel, gameRaiderDefinition } from '../config/balance';
import { TILE_SIZE, WORLD_PX } from '../config/platform';
import { CORNERSTONE_RAIDER_KILLS } from '../content/civicBuild';
import { SPITTERS_PER_ELARIUM, hollowHunt, isHollowHuntKind } from '../content/hollowHunts';
import { addGroundDrop } from './gameplayCommands';
import type { GameState, RaiderKindId, RaiderState, ResourceId } from './state';

/**
 * Fixed hunt rewards, resolved once at a confirmed death (raids.ts damageRaider).
 *
 * Only a Hollow stamped with its encounter pays: a regional site guard always,
 * a live raid wave once per kind per night. Challenge, practice, Lieutenant and
 * boss Hollow carry no stamp, so they keep exactly their own rewards.
 */

/** What the player is told about a reward, read by the scene on the next frame. Never saved. */
export interface HuntRewardNotice {
  readonly x: number;
  readonly y: number;
  readonly message: string;
}

const notices = new WeakMap<GameState, HuntRewardNotice[]>();

/** Rewards that landed since the last call, oldest first. */
export function takeHuntRewards(state: GameState): readonly HuntRewardNotice[] {
  const waiting = notices.get(state) ?? [];
  if (waiting.length > 0) notices.delete(state);
  return waiting;
}

/** Whether this kind's first wave defeat tonight has already paid. */
export function raidBundlePaid(state: GameState, kindId: RaiderKindId): boolean {
  return state.hollowHunts.raidCycle === state.raidCycleIndex && state.hollowHunts.raidPaid.includes(kindId);
}

/** Record a wave bundle as paid for the current night. */
export function markRaidBundlePaid(state: GameState, kindId: RaiderKindId): void {
  const hunts = state.hollowHunts;
  if (hunts.raidCycle !== state.raidCycleIndex) {
    hunts.raidCycle = state.raidCycleIndex;
    hunts.raidPaid = [];
  }
  if (!hunts.raidPaid.includes(kindId)) hunts.raidPaid.push(kindId);
}

function earnsBundle(state: GameState, raider: RaiderState): boolean {
  if (!isHollowHuntKind(raider.kindId)) return false;
  if (raider.encounter === 'regional') return true;
  if (raider.encounter !== 'wave' || raidBundlePaid(state, raider.kindId)) return false;
  markRaidBundlePaid(state, raider.kindId);
  return true;
}

/**
 * Pay for one defeated Hollow. Called exactly once per death.
 *
 * Saves from the old shared rule can still owe one Elarium. It is settled by
 * whichever comes first, its remaining kills or a rewarded Spitter, and then
 * that counter is retired for good.
 */
export function payHuntReward(state: GameState, raider: RaiderState): void {
  // A chaser can fall while it is still crossing the border strip.
  const inside = (value: number) => Math.min(WORLD_PX - TILE_SIZE / 2, Math.max(TILE_SIZE / 2, value));
  const x = inside(raider.x);
  const y = inside(raider.y);
  const drops: Array<[ResourceId, number]> = [];
  let progress = '';
  let elarium = false;
  if (earnsBundle(state, raider) && isHollowHuntKind(raider.kindId)) {
    const hunt = hollowHunt(raider.kindId);
    drops.push([hunt.drop.resource, hunt.drop.amount]);
    if (hunt.elariumEvery !== undefined) {
      if (state.civic.raiderKills > 0) {
        // This Spitter closes the old account, so it starts no new pair.
        state.civic.raiderKills = 0;
        elarium = true;
      } else {
        state.hollowHunts.spitters += 1;
        elarium = state.hollowHunts.spitters >= SPITTERS_PER_ELARIUM;
        if (elarium) state.hollowHunts.spitters = 0;
        else progress = ` · Elarium ${state.hollowHunts.spitters}/${SPITTERS_PER_ELARIUM}`;
      }
    }
  }
  if (!elarium && state.civic.raiderKills > 0) {
    state.civic.raiderKills += 1;
    if (state.civic.raiderKills >= CORNERSTONE_RAIDER_KILLS) {
      state.civic.raiderKills = 0;
      elarium = true;
    }
  }
  if (elarium) drops.push(['cornerstone', 1]);
  if (drops.length === 0) return;
  for (const [resource, amount] of drops) addGroundDrop(state, resource, amount, x, y);
  const waiting = notices.get(state) ?? [];
  notices.set(state, waiting);
  waiting.push({ x, y, message: `${gameRaiderDefinition(state, raider.kindId).displayName} dropped ${
    drops.map(([resource, amount]) => `${amount} ${bagItemLabel(resource)}`).join(' and ')}${progress}` });
}
