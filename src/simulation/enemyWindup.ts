import { multipliedDamage } from './strike';
import type { GameState, RaiderState } from './state';

/**
 * Telegraphed hostile attacks (combat-feel-plan.md, Phase 1).
 *
 * A kind with `windupTicks` no longer hits the instant the player is in reach.
 * It stops, winds up, and at the impact tick swings at the spot the player
 * stood on when the wind-up began. Stepping clear of that spot in any
 * direction — back or sideways — makes it miss, and a miss leaves the raider
 * open: the next player hit inside `openTicks` is a counter that deals bonus
 * damage and staggers it.
 *
 * Everything here is integer ticks and whole pixels, so it survives
 * canonicalizeGameState and replays identically. Presentation only reads it.
 */

/** How far from the marked spot the player must be at impact to dodge. */
export const WINDUP_DODGE_CLEAR_PX = 12;
export const DRIFTER_DODGE_CLEAR_PX = 10;
export const BREAKER_CHARGE_WINDUP_TICKS = 54;
export const BREAKER_CHARGE_TRAVEL_TICKS = 16;
export const BREAKER_CHARGE_REACH_PX = 48;
export const BREAKER_CHARGE_HALF_WIDTH_PX = 11;
export const BREAKER_CHARGE_OPEN_TICKS = 100;
/** A counter hit's damage multiplier, in basis points (1.5×). */
export const COUNTER_DAMAGE_BPS = 15_000;
/** How long a countered raider stands reeling: no steps, no new wind-up. */
export const COUNTER_STAGGER_TICKS = 30;

export function raiderWindingUp(raider: RaiderState): boolean {
  return raider.impactTick !== undefined;
}

/** 0 at the start of the wind-up and 1 at impact; null when not winding up. */
export function raiderWindupProgress(state: GameState, raider: RaiderState): number | null {
  if (raider.impactTick === undefined || raider.windupStartTick === undefined) return null;
  if (raiderCharging(state, raider)) return null;
  const span = Math.max(1, raider.impactTick - raider.windupStartTick);
  return Math.min(1, Math.max(0, (state.tick - raider.windupStartTick) / span));
}

export function raiderCharging(state: GameState, raider: RaiderState): boolean {
  return raider.chargeOriginX !== undefined && raider.impactTick !== undefined && state.tick >= raider.impactTick;
}

export function raiderOpen(state: GameState, raider: RaiderState): boolean {
  return (raider.openUntilTick ?? 0) > state.tick;
}

export function raiderStaggered(state: GameState, raider: RaiderState): boolean {
  return (raider.staggerUntilTick ?? 0) > state.tick;
}

/** Begin a wind-up aimed at the player's current spot. */
export function beginRaiderWindup(state: GameState, raider: RaiderState, windupTicks: number): void {
  raider.windupStartTick = state.tick;
  raider.impactTick = state.tick + Math.max(1, Math.floor(windupTicks));
  // The player walks on fractional pixels; the mark must stay whole.
  raider.strikeX = Math.round(state.player.x);
  raider.strikeY = Math.round(state.player.y);
}

/**
 * Drop a pending wind-up without resolving it — the raider lost interest, the
 * player respawned, or it was pulled onto a wall. Returns whether anything
 * was cleared.
 */
export function cancelRaiderWindup(raider: RaiderState): boolean {
  if (raider.impactTick === undefined && raider.windupStartTick === undefined) return false;
  delete raider.windupStartTick;
  delete raider.impactTick;
  delete raider.strikeX;
  delete raider.strikeY;
  delete raider.chargeOriginX;
  delete raider.chargeOriginY;
  return true;
}

/** Whether the player is still standing on the marked spot. */
export function playerOnStrikeMark(state: GameState, raider: RaiderState): boolean {
  const dx = state.player.x - (raider.strikeX ?? state.player.x);
  const dy = state.player.y - (raider.strikeY ?? state.player.y);
  const clearance = raider.kindId === 'drifter' ? DRIFTER_DODGE_CLEAR_PX : WINDUP_DODGE_CLEAR_PX;
  return dx * dx + dy * dy <= clearance ** 2;
}

/** Leave the raider open after a missed swing. */
export function openRaiderAfterMiss(state: GameState, raider: RaiderState, openTicks: number): void {
  cancelRaiderWindup(raider);
  if (openTicks > 0) raider.openUntilTick = state.tick + Math.floor(openTicks);
}

export interface CounterHit {
  damage: number;
  countered: boolean;
}

/**
 * The player's share of a hit on a raider. Inside an opening it is multiplied
 * and staggers; the opening is spent either way, so one dodge buys one counter.
 */
export function counterRaiderHit(state: GameState, raider: RaiderState, damage: number): CounterHit {
  if (!raiderOpen(state, raider)) return { damage, countered: false };
  delete raider.openUntilTick;
  raider.staggerUntilTick = state.tick + COUNTER_STAGGER_TICKS;
  return { damage: multipliedDamage(damage, COUNTER_DAMAGE_BPS), countered: true };
}
