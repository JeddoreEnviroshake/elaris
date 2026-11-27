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

/** Aiming at an occupied wall edge always previews the next block on top. */
export function wallPlacementLevel(
  buildings: readonly BuildingState[], definition: BuildableDefinition,
  tileX: number, tileY: number, options: { boundaryEdge?: BoundaryEdge | undefined; rotated?: boolean | undefined },
): number {
  if (definition.boundaryClass !== 'wall') return 0;
  const key = wallStackKey({ tileX, tileY, ...options });
  let level = 0;
  for (const building of buildings) {
    const blocks = boundaryBlockCount(building);
    if (blocks && wallStackKey(building) === key) {
      level = Math.max(level, (building.wallLevel ?? 0) + blocks);
    }
  }
  return level;
}

/** Remaining blocks settle after demolition, Undo, or combat removes support. */
export function settleWallStack(buildings: readonly BuildingState[], removed: BuildingState): void {
  const blocks = boundaryBlockCount(removed);
  if (!blocks) return;
  const key = wallStackKey(removed);
  for (const building of buildings) {
    if (buildableById(building.definitionId).boundaryClass === 'wall'
      && (building.wallLevel ?? 0) > (removed.wallLevel ?? 0) && wallStackKey(building) === key) {
      building.wallLevel = (building.wallLevel ?? 0) - blocks;
    }
  }
}
