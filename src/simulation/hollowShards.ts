import { TILE_SIZE } from '../config/platform';
import { buildableById } from '../content/buildingParts';
import { boundarySpan } from './buildingGeometry';
import { wallSpriteBounds, type Bounds } from './buildingCollision';
import { isTownPositionBlocked } from './town';
import type { GameState, HollowShard, RaiderState } from './state';

export const SPITTER_RANGE_PX = 8 * TILE_SIZE;
export const HOLLOW_SHARD_SPEED_PX_PER_TICK = 5;
export const HOLLOW_SHARD_HEIGHT = 0.84;
const HIT_RADIUS_PX = 9;

export function launchHollowShard(state: GameState, raider: RaiderState, damage: number): void {
  const dx = (raider.strikeX ?? raider.x) - raider.x;
  const dy = (raider.strikeY ?? raider.y) - raider.y;
  const length = Math.hypot(dx, dy);
  const reach = SPITTER_RANGE_PX + TILE_SIZE;
  (state.hollowShards ??= []).push({
    id: state.nextEntityId++, fromX: raider.x, fromY: raider.y,
    toX: raider.x + Math.round(length ? dx * reach / length : 0),
    toY: raider.y + Math.round(length ? dy * reach / length : reach),
    firedAtTick: state.tick, damage, ...(raider.encounter === 'regional' ? { field: true as const } : {}),
  });
}

export function hollowShardPosition(shard: HollowShard, tick: number): { x: number; y: number; fraction: number } {
  const dx = shard.toX - shard.fromX;
  const dy = shard.toY - shard.fromY;
  const fraction = Math.max(0, Math.min(1, (tick - shard.firedAtTick) * HOLLOW_SHARD_SPEED_PX_PER_TICK / Math.hypot(dx, dy)));
  return { x: shard.fromX + dx * fraction, y: shard.fromY + dy * fraction, fraction };
}

type Point = { x: number; y: number };

/** Entry along a segment, including corners and the seam between wall blocks. */
function boxEntry(from: Point, to: Point, bounds: Bounds): number {
  let start = 0;
  let end = 1;
  for (const [origin, delta, low, high] of [
    [from.x, to.x - from.x, bounds.left, bounds.right],
    [from.y, to.y - from.y, bounds.top, bounds.bottom],
  ] as const) {
    if (delta === 0) {
      if (origin < low || origin > high) return Infinity;
      continue;
    }
    const a = (low - origin) / delta;
    const b = (high - origin) / delta;
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
    if (start > end) return Infinity;
  }
  return start;
}

export function hollowShardWallEntry(state: GameState, from: Point, to: Point): number {
  let entry = Infinity;
  for (const building of state.buildings) {
    if (building.fitting === 'gate') {
      const box = wallSpriteBounds(building);
      const extra = (boundarySpan(buildableById(building.definitionId)) - 1) * TILE_SIZE;
      if (building.boundaryEdge === 'north' || building.boundaryEdge === 'south') box.right += extra;
      else box.bottom += extra;
      entry = Math.min(entry, boxEntry(from, to, box));
      continue;
    }
    if (buildableById(building.definitionId).boundaryClass !== 'wall' || (building.wallLevel ?? 0) !== 0) continue;
    entry = Math.min(entry, boxEntry(from, to, wallSpriteBounds(building)));
  }
  return entry;
}

export function hollowShardStep(state: GameState, shard: HollowShard, canHit: boolean): 'hit' | 'gone' | 'flying' {
  const from = hollowShardPosition(shard, state.tick - 1);
  const to = hollowShardPosition(shard, state.tick);
  const wall = hollowShardWallEntry(state, from, to);
  if (isTownPositionBlocked(state, to.x, to.y)) return 'gone';
  if (canHit && (state.player.elevation ?? 0) < HOLLOW_SHARD_HEIGHT * 1000) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      const px = state.player.x - from.x;
      const py = state.player.y - from.y;
      const along = (px * dx + py * dy) / length;
      const side = (px * dy - py * dx) / length;
      if (Math.abs(side) <= HIT_RADIUS_PX) {
        const half = Math.sqrt(HIT_RADIUS_PX ** 2 - side ** 2);
        const entry = Math.max(0, along - half) / length;
        if (along + half >= 0 && entry <= 1 && entry < wall) return 'hit';
      }
    }
  }
  return wall <= 1 || to.fraction >= 1 ? 'gone' : 'flying';
}
