import { buildableById, type BuildableDefinition } from '../content/buildingParts';
import type { BoundaryEdge, BuildingState } from './state';
import { boundaryCenterPx, effectiveBoundaryEdge } from './buildingGeometry';
import { TILE_SIZE } from '../config/platform';
import { boundaryEdgeKey } from './environmentProgress';

/** Vertical spacing in world tiles, matching the solid wall panels. */
export const WALL_BLOCK_HEIGHT = 1.1;
export const DOOR_BLOCKS = 2;
export const DOOR_HEIGHT = DOOR_BLOCKS * WALL_BLOCK_HEIGHT;

/** Doors reserve two blocks; walls reserve one at their saved level. */
export function boundaryBlockCount(building: BuildingState): number {
  const kind = buildableById(building.definitionId).boundaryClass;
  return kind === 'door' ? DOOR_BLOCKS : kind === 'wall' ? 1 : 0;
}

/** Pick visible wall panels, including their tops, rather than ground behind them.
 * The ray uses world tiles with y as height; the result is the saved shared edge. */
export function wallBuildRayTarget(
  buildings: readonly BuildingState[], origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number }, maxDistance: number,
): { x: number; y: number } | null {
  const hit = wallBuildRayHit(buildings, origin, direction, maxDistance);
  return hit ? { x: hit.x, y: hit.y } : null;
}

/** `wallBuildRayTarget` plus how far along the ray the panel was met. */
export function wallBuildRayHit(
  buildings: readonly BuildingState[], origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number }, maxDistance: number,
): { x: number; y: number; distance: number } | null {
  let nearest = maxDistance;
  let target: { x: number; y: number; distance: number } | null = null;
  for (const building of buildings) {
    const blocks = boundaryBlockCount(building);
    if (!blocks) continue;
    const edge = effectiveBoundaryEdge(building);
    const center = boundaryCenterPx(building.tileX, building.tileY, edge, 1);
    const horizontal = edge === 'north' || edge === 'south';
    const x = center.x / TILE_SIZE, z = center.y / TILE_SIZE;
    const bottom = (building.wallLevel ?? 0) * WALL_BLOCK_HEIGHT;
    const min = { x: x - (horizontal ? .5 : .1), y: bottom, z: z - (horizontal ? .1 : .5) };
    const max = { x: x + (horizontal ? .5 : .1), y: bottom + blocks * WALL_BLOCK_HEIGHT, z: z + (horizontal ? .1 : .5) };
    let enter = 0, leave = nearest;
    for (const axis of ['x', 'y', 'z'] as const) {
      if (Math.abs(direction[axis]) < 1e-9) {
        if (origin[axis] < min[axis] || origin[axis] > max[axis]) { leave = -1; break; }
      } else {
        const a = (min[axis] - origin[axis]) / direction[axis];
        const b = (max[axis] - origin[axis]) / direction[axis];
        enter = Math.max(enter, Math.min(a, b)); leave = Math.min(leave, Math.max(a, b));
      }
    }
    if (enter <= leave) { nearest = enter; target = { x, y: z, distance: enter }; }
  }
  return target;
}

export function wallStackKey(building: { tileX: number; tileY: number; boundaryEdge?: BoundaryEdge | undefined; rotated?: boolean | undefined }): string {
  return boundaryEdgeKey(building.tileX, building.tileY, effectiveBoundaryEdge(building));
}

/** Player elevation (thousandths of a tile) of one wall block, matching verticalMovement. */
const WALL_BLOCK_ELEVATION = 1100;
/** Feet this close under a ceiling's top still count as standing on it. */
const STANDING_TOLERANCE = 50;

/** Ceiling levels on either tile that shares this edge: each is a floor a wall can stand on. */
export function ceilingLevelsAtEdge(
  buildings: readonly BuildingState[],
  at: { tileX: number; tileY: number; boundaryEdge?: BoundaryEdge | undefined; rotated?: boolean | undefined },
): Set<number> {
  const edge = effectiveBoundaryEdge(at);
  const otherX = at.tileX + (edge === 'west' ? -1 : edge === 'east' ? 1 : 0);
  const otherY = at.tileY + (edge === 'north' ? -1 : edge === 'south' ? 1 : 0);
  const levels = new Set<number>();
  for (const building of buildings) {
    if (buildableById(building.definitionId).layer !== 'ceiling') continue;
    if ((building.tileX === at.tileX && building.tileY === at.tileY) || (building.tileX === otherX && building.tileY === otherY)) {
      levels.add(building.ceilingLevel ?? 1);
    }
  }
  return levels;
}

/**
 * Aiming at an occupied wall edge always previews the next block on top.
 * Standing on a ceiling, an edge of that ceiling takes a wall at the
 * ceiling's level (an upper storey), even with no wall underneath it.
 * From the ground the stack starts at 0 as before, so walls can still go
 * under an overhang. `standingElevation` is the builder's feet height.
 */
export function wallPlacementLevel(
  buildings: readonly BuildingState[], definition: BuildableDefinition,
  tileX: number, tileY: number, options: { boundaryEdge?: BoundaryEdge | undefined; rotated?: boolean | undefined },
  standingElevation = 0,
): number {
  if (definition.boundaryClass !== 'wall') return 0;
  const at = { tileX, tileY, ...options };
  const key = wallStackKey(at);
  const stack = buildings.filter((building) => boundaryBlockCount(building) > 0 && wallStackKey(building) === key);
  let level = 0;
  for (const ceilingLevel of ceilingLevelsAtEdge(buildings, at)) {
    if (ceilingLevel * WALL_BLOCK_ELEVATION <= standingElevation + STANDING_TOLERANCE) level = Math.max(level, ceilingLevel);
  }
  // Climb past every block occupying the chosen level to the first free slot.
  for (;;) {
    const blocker = stack.find((building) => (building.wallLevel ?? 0) <= level
      && level < (building.wallLevel ?? 0) + boundaryBlockCount(building));
    if (!blocker) return level;
    level = (blocker.wallLevel ?? 0) + boundaryBlockCount(blocker);
  }
}

/**
 * Remaining blocks settle after demolition, Undo, or combat removes support.
 * Only the run resting on the removed block drops; a block standing on a
 * ceiling at that edge keeps its level, and so does everything above it.
 */
export function settleWallStack(buildings: readonly BuildingState[], removed: BuildingState): void {
  const blocks = boundaryBlockCount(removed);
  if (!blocks) return;
  const key = wallStackKey(removed);
  const ceilings = ceilingLevelsAtEdge(buildings, removed);
  const run: BuildingState[] = [];
  let top = (removed.wallLevel ?? 0) + blocks;
  for (;;) {
    if (ceilings.has(top)) break;
    const next = buildings.find((building) => buildableById(building.definitionId).boundaryClass === 'wall'
      && (building.wallLevel ?? 0) === top && wallStackKey(building) === key);
    if (!next) break;
    run.push(next);
    top += boundaryBlockCount(next);
  }
  for (const building of run) building.wallLevel = (building.wallLevel ?? 0) - blocks;
}

/** Raised wall blocks with neither a block ending under them nor a ceiling at their level. */
export function strandedWalls(buildings: readonly BuildingState[]): BuildingState[] {
  return buildings.filter((building) => {
    const level = building.wallLevel ?? 0;
    if (level <= 0 || buildableById(building.definitionId).boundaryClass !== 'wall') return false;
    if (ceilingLevelsAtEdge(buildings, building).has(level)) return false;
    const key = wallStackKey(building);
    return !buildings.some((other) => other !== building && boundaryBlockCount(other) > 0
      && (other.wallLevel ?? 0) + boundaryBlockCount(other) === level && wallStackKey(other) === key);
  });
}
