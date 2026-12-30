import { buildableById, isPillar, PILLAR_BLOCKS } from '../content/buildingParts';
import type { BuildingState } from './state';
import { effectiveBoundaryEdge } from './buildingGeometry';
import { cellKey } from './environmentProgress';
import { boundaryBlockCount, WALL_BLOCK_HEIGHT } from './wallStacking';

/** Tile steps from a wall or pillar; the tile touching it is step 1. */
export const MAX_CEILING_SPAN = 3;
const STEPS = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

/**
 * Each wall block can support a ceiling along either side of its top edge,
 * and each pillar the tile it stands on, at its top.
 */
function wallSupports(buildings: readonly BuildingState[]): Map<number, Set<string>> {
  const supports = new Map<number, Set<string>>();
  for (const building of buildings) {
    if (isPillar(building.definitionId)) {
      const cells = supports.get(PILLAR_BLOCKS) ?? new Set<string>();
      cells.add(cellKey(building.tileX, building.tileY));
      supports.set(PILLAR_BLOCKS, cells);
      continue;
    }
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

/** Orthogonal ceiling paths; touching a wall or pillar is step 1, and step MAX_CEILING_SPAN is legal. */
function distanceToSupport(buildings: readonly BuildingState[], x: number, y: number, level: number, supports: Set<string>,
  maxSpan = MAX_CEILING_SPAN): number | null {
  const ceilings = new Set(buildings.filter(building => buildableById(building.definitionId).layer === 'ceiling'
    && building.ceilingLevel === level).map(building => cellKey(building.tileX, building.tileY)));
  const queue = [{ x, y, distance: 1 }];
  const visited = new Set([cellKey(x, y)]);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor]!;
    if (supports.has(cellKey(current.x, current.y))) return current.distance;
    if (current.distance >= maxSpan) continue;
    for (const [dx, dy] of STEPS) {
      const nx = current.x + dx, ny = current.y + dy, key = cellKey(nx, ny);
      if (visited.has(key) || !ceilings.has(key)) continue;
      visited.add(key); queue.push({ x: nx, y: ny, distance: current.distance + 1 });
    }
  }
  return null;
}

/**
 * The wall/ceiling plane a ceiling tile here joins. With `preferredLevel`
 * (the plane the crosshair aimed at) that level is used when it is connected,
 * and the tile is refused otherwise, so a ceiling can sit at any wall height.
 * Without it, the highest connected free plane wins.
 */
export function ceilingPlacementLevel(
  buildings: readonly BuildingState[], x: number, y: number, preferredLevel?: number,
): number | null {
  const supports = wallSupports(buildings);
  if (preferredLevel !== undefined) {
    const cells = supports.get(preferredLevel);
    if (pillarPiercesCeiling(buildings, x, y, preferredLevel)) return null;
    return cells && distanceToSupport(buildings, x, y, preferredLevel, cells) !== null ? preferredLevel : null;
  }
  for (const level of [...supports.keys()].sort((a, b) => b - a)) {
    if (ceilingOccupied(buildings, x, y, level) || pillarPiercesCeiling(buildings, x, y, level)) continue;
    if (distanceToSupport(buildings, x, y, level, supports.get(level)!) !== null) return level;
  }
  return null;
}

/**
 * The highest connected free plane lower than `belowHeight` (tiles). Looking
 * down at the ground picks the level under the eye this way, while looking up
 * picks a plane with the ray, so every wall height can take a ceiling.
 */
export function ceilingPlacementLevelBelow(
  buildings: readonly BuildingState[], x: number, y: number, belowHeight: number,
): number | null {
  const supports = wallSupports(buildings);
  for (const level of [...supports.keys()].sort((a, b) => b - a)) {
    if (level * WALL_BLOCK_HEIGHT >= belowHeight || ceilingOccupied(buildings, x, y, level)
      || pillarPiercesCeiling(buildings, x, y, level)) continue;
    if (distanceToSupport(buildings, x, y, level, supports.get(level)!) !== null) return level;
  }
  return null;
}

function ceilingOccupied(buildings: readonly BuildingState[], x: number, y: number, level: number): boolean {
  return buildings.some(building => buildableById(building.definitionId).layer === 'ceiling'
    && building.tileX === x && building.tileY === y && building.ceilingLevel === level);
}

/** Whether a pillar here pokes up through a ceiling tile below its top. */
export function pillarPiercesCeiling(buildings: readonly BuildingState[], x: number, y: number, level: number): boolean {
  return level < PILLAR_BLOCKS && buildings.some(building => isPillar(building.definitionId)
    && building.tileX === x && building.tileY === y);
}

/** A ceiling tile below a pillar's top here, which a new pillar would poke through. */
export function ceilingBelowPillarTop(buildings: readonly BuildingState[], x: number, y: number): BuildingState | null {
  return buildings.find(building => buildableById(building.definitionId).layer === 'ceiling'
    && building.tileX === x && building.tileY === y && (building.ceilingLevel ?? 1) < PILLAR_BLOCKS) ?? null;
}

/** Ceilings farther than MAX_CEILING_SPAN steps (or, with `maxSpan`, that far) from any support. */
export function unsupportedCeilings(buildings: readonly BuildingState[], maxSpan = MAX_CEILING_SPAN): BuildingState[] {
  const supports = wallSupports(buildings);
  return buildings.filter(building => buildableById(building.definitionId).layer === 'ceiling'
    && distanceToSupport(buildings, building.tileX, building.tileY, building.ceilingLevel ?? 1,
      supports.get(building.ceilingLevel ?? 1) ?? new Set(), maxSpan) === null);
}

/**
 * Ceilings that losing a support would bring down, given the state before.
 * A tile past the span already (built under the older, longer limit) is
 * grandfathered while any chain still links it to a support; a tile that was
 * held before falls as soon as it is past the span.
 */
export function ceilingsBroughtDown(
  before: readonly BuildingState[], after: readonly BuildingState[],
): BuildingState[] {
  const alreadyLong = new Set(unsupportedCeilings(before).map(part => part.id));
  const loose = new Set(unsupportedCeilings(after, Number.MAX_SAFE_INTEGER).map(part => part.id));
  return unsupportedCeilings(after).filter(part => !alreadyLong.has(part.id) || loose.has(part.id));
}

/** Aim at the supported overhead plane, including when looking up from inside. */
export function ceilingBuildRayTarget(
  buildings: readonly BuildingState[], origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number }, maxDistance: number,
): { x: number; y: number; level: number } | null {
  const hit = ceilingBuildRayHit(buildings, origin, direction, maxDistance);
  return hit ? { x: hit.x, y: hit.y, level: hit.level } : null;
}

/**
 * `ceilingBuildRayTarget` plus the distance along the ray. With `standingHeight`
 * (the height of the player's feet), a plane between the feet and the eye is
 * skipped: looking down past a one-block wall top at the ground must aim at
 * the ground, not at an invisible plane a few tiles short of it. Standing on a
 * roof still aims along that roof's own level.
 *
 * Every connected wall height is a plane, not only the top one: the nearest
 * free plane the ray crosses wins, and `level` says which, so the placement
 * snaps to the wall level the player is looking at.
 */
export function ceilingBuildRayHit(
  buildings: readonly BuildingState[], origin: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number }, maxDistance: number, standingHeight?: number,
): { x: number; y: number; distance: number; level: number } | null {
  if (Math.abs(direction.y) < 1e-9) return null;
  let nearest = maxDistance;
  let target: { x: number; y: number; distance: number; level: number } | null = null;
  for (const level of wallSupports(buildings).keys()) {
    const height = level * WALL_BLOCK_HEIGHT;
    if (standingHeight !== undefined && height > standingHeight + 0.05 && height < origin.y) continue;
    const distance = (height - origin.y) / direction.y;
    if (distance < 0 || distance > nearest) continue;
    const x = origin.x + direction.x * distance, y = origin.z + direction.z * distance;
    const tileX = Math.floor(x), tileY = Math.floor(y);
    // A plane already tiled here lets the ray carry on to the next one.
    if (ceilingOccupied(buildings, tileX, tileY, level)
      || ceilingPlacementLevel(buildings, tileX, tileY, level) !== level) continue;
    nearest = distance; target = { x, y, distance, level };
  }
  return target;
}
