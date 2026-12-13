import { buildableById } from '../content/buildingParts';
import type { BuildingState } from './state';
import { effectiveBoundaryEdge } from './buildingGeometry';
import { cellKey } from './environmentProgress';
import { boundaryBlockCount, WALL_BLOCK_HEIGHT } from './wallStacking';

export const MAX_CEILING_SPAN = 10;
const STEPS = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

/** Each wall block can support a ceiling along either side of its top edge. */
function wallSupports(buildings: readonly BuildingState[]): Map<number, Set<string>> {
  const supports = new Map<number, Set<string>>();
  for (const building of buildings) {
    const blocks = boundaryBlockCount(building);
    if (!blocks) continue;
    const level = (building.wallLevel ?? 0) + blocks;
    const cells = supports.get(level) ?? new Set<string>();
    const edge = effectiveBoundaryEdge(building);
    cells.add(cellKey(building.tileX, building.tileY));
    cells.add(cellKey(building.tileX + (edge === 'west' ? -1 : edge === 'east' ? 1 : 0),
      building.tileY + (edge === 'north' ? -1 : edge === 'south' ? 1 : 0)));
    supports.set(level, cells);
  }
  return supports;
}

/** Orthogonal ceiling paths; touching a wall is step 1, and step 10 is legal. */
function distanceToSupport(buildings: readonly BuildingState[], x: number, y: number, level: number, supports: Set<string>): number | null {
  const ceilings = new Set(buildings.filter(building => buildableById(building.definitionId).layer === 'ceiling'
    && building.ceilingLevel === level).map(building => cellKey(building.tileX, building.tileY)));
  const queue = [{ x, y, distance: 1 }];
  const visited = new Set([cellKey(x, y)]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor]!;
    if (supports.has(cellKey(current.x, current.y))) return current.distance;
    if (current.distance >= MAX_CEILING_SPAN) continue;
    for (const [dx, dy] of STEPS) {
      const nx = current.x + dx, ny = current.y + dy, key = cellKey(nx, ny);
      if (visited.has(key) || !ceilings.has(key)) continue;
      visited.add(key); queue.push({ x: nx, y: ny, distance: current.distance + 1 });
    }
  }
  return null;
}

/** Prefer the highest connected wall/ceiling plane that can carry this tile. */
export function ceilingPlacementLevel(buildings: readonly BuildingState[], x: number, y: number): number | null {
  const supports = wallSupports(buildings);
  for (const level of [...supports.keys()].sort((a, b) => b - a)) {
    if (buildings.some(building => buildableById(building.definitionId).layer === 'ceiling'
      && building.tileX === x && building.tileY === y && building.ceilingLevel === level)) continue;
    if (distanceToSupport(buildings, x, y, level, supports.get(level)!) !== null) return level;
  }
  return null;
}

export function unsupportedCeilings(buildings: readonly BuildingState[]): BuildingState[] {
  const supports = wallSupports(buildings);
  return buildings.filter(building => buildableById(building.definitionId).layer === 'ceiling'
    && distanceToSupport(buildings, building.tileX, building.tileY, building.ceilingLevel ?? 1,
      supports.get(building.ceilingLevel ?? 1) ?? new Set()) === null);
}

/** Aim at the supported overhead plane, including when looking up from inside. */
export function ceilingBuildRayTarget(
  buildings: readonly BuildingState[], origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number }, maxDistance: number,
): { x: number; y: number } | null {
  const hit = ceilingBuildRayHit(buildings, origin, direction, maxDistance);
  return hit ? { x: hit.x, y: hit.y } : null;
}

/**
 * `ceilingBuildRayTarget` plus the distance along the ray. With `standingHeight`
 * (the height of the player's feet), a plane between the feet and the eye is
 * skipped: looking down past a one-block wall top at the ground must aim at
 * the ground, not at an invisible plane a few tiles short of it. Standing on a
 * roof still aims along that roof's own level.
 */
export function ceilingBuildRayHit(
  buildings: readonly BuildingState[], origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number }, maxDistance: number, standingHeight?: number,
): { x: number; y: number; distance: number } | null {
  if (Math.abs(direction.y) < 1e-9) return null;
  let nearest = maxDistance;
  let target: { x: number; y: number; distance: number } | null = null;
  for (const level of wallSupports(buildings).keys()) {
    const height = level * WALL_BLOCK_HEIGHT;
    if (standingHeight !== undefined && height > standingHeight + 0.05 && height < origin.y) continue;
    const distance = (height - origin.y) / direction.y;
    if (distance < 0 || distance > nearest) continue;
    const x = origin.x + direction.x * distance, y = origin.z + direction.z * distance;
    if (ceilingPlacementLevel(buildings, Math.floor(x), Math.floor(y)) !== level) continue;
    nearest = distance; target = { x, y, distance };
  }
  return target;
}
