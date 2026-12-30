import { dungeonPathClear } from '../content/dungeons';
import { gameToolDefinition } from '../config/balance';
import { PRACTICE_DUMMY_RADIUS_PX, practiceDummies, practiceDummy, type PracticeDummy } from './practiceDummies';
import { payUseCost, strikeBlockedReason, strikeProfile, strikeReachPx } from './strike';
import { actionCooldown } from './characterProgression';
import type { GameState } from './state';

/**
 * A melee swing at a practice dummy: fists or whatever tool is in hand.
 *
 * The damage is exactly what the same swing would deal a creature
 * (`strikeProfile(state, 'creature')`, Melee Damage included), so the number
 * on the dummy is the weapon's baseline against something alive. Practice
 * spends the swing's stamina and cooldown like a real hit, but never wears the
 * tool: a training post must not quietly break the sword being tested.
 */
export interface DummyStrikeResult {
  readonly ok: boolean;
  readonly message: string;
  readonly id?: string;
  readonly x?: number;
  readonly y?: number;
  readonly damage?: number;
}

/** A dummy's body edge counts as in reach, so a swing at a post does not need the player inside it. */
function reachTo(state: GameState, dummy: PracticeDummy): number {
  return Math.max(0, Math.hypot(dummy.x - state.player.x, dummy.y - state.player.y) - PRACTICE_DUMMY_RADIUS_PX);
}

/** The nearest dummy a swing can reach, or null. */
export function nearestDummyInReach(state: GameState, reachPx = strikeReachPx(state)): PracticeDummy | null {
  let best: PracticeDummy | null = null;
  let bestDistance = reachPx;
  for (const dummy of practiceDummies(state)) {
    const distance = reachTo(state, dummy);
    if (distance > bestDistance) continue;
    best = dummy; bestDistance = distance;
  }
  return best;
}

export function strikePracticeDummy(state: GameState, dummyId?: string): DummyStrikeResult {
  if (state.pendingRespawn) return { ok: false, message: 'Cannot attack while defeated.' };
  const dummy = dummyId ? practiceDummy(state, dummyId) ?? null : nearestDummyInReach(state);
  if (!dummy) return { ok: false, message: 'No practice dummy in reach' };
  const blocked = strikeBlockedReason(state);
  if (blocked) return { ok: false, message: blocked, id: dummy.id };
  if (reachTo(state, dummy) > strikeReachPx(state)) return { ok: false, message: 'Too far — move closer', id: dummy.id };
  if (!dungeonPathClear(state.currentArea.key, state.player.x, state.player.y, dummy.x, dummy.y))
    return { ok: false, message: 'A wall blocks the dummy', id: dummy.id };
  const profile = strikeProfile(state, 'creature');
  if (profile.tool && profile.tool.durability <= 0) {
    return { ok: false, message: `${gameToolDefinition(state, profile.tool.definitionId).displayName} is broken. Repair it first.`, id: dummy.id };
  }
  if (profile.damage <= 0) return { ok: false, message: 'That tool cannot be used as a weapon', id: dummy.id };
  payUseCost(state, profile.cost);
  state.actionCooldownUntilTick = state.tick + actionCooldown(state, profile.cooldownTicks);
  return { ok: true, message: `Practice dummy · ${profile.damage} damage`, id: dummy.id, x: dummy.x, y: dummy.y, damage: profile.damage };
}
