import { TILE_SIZE } from '../config/platform';
import type { GameState } from '../simulation/state';

/**
 * Cosmetic only: the battle companion's assist already landed in the sim the
 * moment the player's hit did. This module turns that invisible bonus damage
 * into a visible lunge (or, for a far target, a short hop and a thrown bolt).
 *
 * The renderer detects an assist from a state diff — the companion's
 * `nextBattleAbilityTick` jumping forward — so the sim never calls presentation.
 */
export const COMPANION_ASSIST_MS = 760;
/** Beyond this many tiles the companion stays near the player and throws a bolt instead of lunging. */
export const COMPANION_LUNGE_MAX_TILES = 6;
/** The rig stops this far short of the target's centre (plus its own body radius). */
const STAND_OFF_TILES = 0.85;
/** How long a player strike point stays the best guess for where the assist landed. */
const STRIKE_POINT_FRESH_MS = 1500;
/** Fallback search radius around the player when there is no fresh strike point. */
const NEAREST_ENEMY_TILES = 12;

export interface CompanionAssistCue {
  readonly creatureId: string;
  readonly startedAt: number;
  /** Target in source pixels. */
  readonly x: number;
  readonly y: number;
}

/**
 * The newest battle-companion assist, if `nextBattleAbilityTick` advanced
 * since the last frame. `seen` keeps the last value per creature; first sight
 * only records it, so loading a save never replays an old assist.
 */
export function detectCompanionAssist(state: GameState, seen: Map<string, number>): string | null {
  const companion = state.ownedCreatures.find(creature => creature.id === state.battleCompanionId);
  if (!companion) return null;
  const next = companion.nextBattleAbilityTick ?? 0;
  const previous = seen.get(companion.id);
  seen.set(companion.id, next);
  return previous !== undefined && next > previous ? companion.id : null;
}

/**
 * Where the assist most plausibly landed: the live enemy nearest the player's
 * fresh strike point, else the nearest enemy to the player, else the strike
 * point itself (the hit may have killed the target already).
 */
export function companionAssistTarget(
  state: GameState,
  strike: { x: number; y: number; ageMs: number } | null,
): { x: number; y: number } | null {
  const anchor = strike && strike.ageMs <= STRIKE_POINT_FRESH_MS ? strike : null;
  const nearest = (from: { x: number; y: number }, limit: number): { x: number; y: number } | null => {
    let best: { x: number; y: number } | null = null;
    let bestDistance = limit;
    for (const enemy of [...state.raiders, ...state.wildCreatures]) {
      if (enemy.hp <= 0) continue;
      const distance = Math.hypot(enemy.x - from.x, enemy.y - from.y);
      if (distance <= bestDistance) { best = { x: enemy.x, y: enemy.y }; bestDistance = distance; }
    }
    return best;
  };
  // A bow's strike point is the end of its range, not the target, so a miss
  // near the anchor still falls back to the enemy nearest the player.
  const best = (anchor ? nearest(anchor, 3 * TILE_SIZE) : null) ?? nearest(state.player, NEAREST_ENEMY_TILES * TILE_SIZE);
  return best ?? (anchor ? { x: anchor.x, y: anchor.y } : null);
}

/** Dash out fast, hang at the target through the strike, trot back. */
export function companionLungeReach(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  if (p < 0.3) { const t = p / 0.3; return 1 - (1 - t) * (1 - t); }
  if (p < 0.55) return 1;
  const t = (p - 0.55) / 0.45;
  return 1 - t * t * (3 - 2 * t);
}

/** The point (world units, one per tile) the rig is drawn at mid-assist. */
export function companionLungePosition(
  slot: { x: number; z: number },
  target: { x: number; z: number },
  progress: number,
  bodyRadiusTiles: number,
): { x: number; z: number; ranged: boolean } {
  const dx = target.x - slot.x, dz = target.z - slot.z;
  const distance = Math.hypot(dx, dz);
  const ranged = distance > COMPANION_LUNGE_MAX_TILES;
  const gap = ranged ? Math.min(1.2, distance) : Math.max(0, distance - STAND_OFF_TILES - bodyRadiusTiles);
  if (distance < 1e-6 || gap <= 0) return { x: slot.x, z: slot.z, ranged };
  const travel = gap * companionLungeReach(progress) / distance;
  return { x: slot.x + dx * travel, z: slot.z + dz * travel, ranged };
}

/** The moment in the assist the blow lands (the 'attack' motion's strike peak). */
export const COMPANION_STRIKE_AT = 0.4;
