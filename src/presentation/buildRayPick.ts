import { buildableById } from '../content/buildingParts';
import { TILE_SIZE } from '../config/platform';
import { boundaryCenterPx, buildingBoundarySpan, effectiveBoundaryEdge, effectiveBuildingDimensions } from '../simulation/buildingGeometry';
import type { BuildingState } from '../simulation/state';
import { DOOR_HEIGHT, WALL_BLOCK_HEIGHT } from '../simulation/wallStacking';
import { isStairs } from '../simulation/verticalMovement';

/**
 * First-person part picking for Upgrade and Delete: the part the crosshair
 * ray actually touches first, not "the topmost part over the ground point".
 * Coordinates are world tiles with y as height (x/z on the map, z = world y).
 */
export type Vec3 = { x: number; y: number; z: number };
type Box = { min: Vec3; max: Vec3 };

/** Entry distance of a ray into an axis-aligned box, or null when it misses within `maxDistance`. */
export function rayBoxEntry(origin: Vec3, direction: Vec3, box: Box, maxDistance: number): number | null {
  let enter = 0, leave = maxDistance;
  for (const axis of ['x', 'y', 'z'] as const) {
    if (Math.abs(direction[axis]) < 1e-9) {
      if (origin[axis] < box.min[axis] || origin[axis] > box.max[axis]) return null;
      continue;
    }
    const a = (box.min[axis] - origin[axis]) / direction[axis];
    const b = (box.max[axis] - origin[axis]) / direction[axis];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter > leave) return null;
  }
  return enter;
}

/** The solid a placed part occupies, close to how the renderer draws it. */
export function buildingPickBox(building: BuildingState): Box {
  const def = buildableById(building.definitionId);
  if (def.layer === 'boundary') {
    const edge = effectiveBoundaryEdge(building);
    const span = buildingBoundarySpan(building);
    const center = boundaryCenterPx(building.tileX, building.tileY, edge, span);
    const horizontal = edge === 'north' || edge === 'south';
    const x = center.x / TILE_SIZE, z = center.y / TILE_SIZE;
    const bottom = (building.wallLevel ?? 0) * WALL_BLOCK_HEIGHT;
    const height = def.boundaryClass === 'door' ? DOOR_HEIGHT
      : def.boundaryClass === 'wall' ? WALL_BLOCK_HEIGHT : 0.75;
    const halfAlong = span / 2, halfAcross = 0.1;
    return {
      min: { x: x - (horizontal ? halfAlong : halfAcross), y: bottom, z: z - (horizontal ? halfAcross : halfAlong) },
      max: { x: x + (horizontal ? halfAlong : halfAcross), y: bottom + height, z: z + (horizontal ? halfAcross : halfAlong) },
    };
  }
  const dimensions = effectiveBuildingDimensions(building);
  const min = { x: building.tileX, z: building.tileY };
  const max = { x: building.tileX + dimensions.tilesWide, z: building.tileY + dimensions.tilesHigh };
  if (def.layer === 'ceiling') {
    const y = (building.ceilingLevel ?? 1) * WALL_BLOCK_HEIGHT;
    return { min: { ...min, y: y - 0.08 }, max: { ...max, y: y + 0.12 } };
  }
  if (def.layer === 'surface') return { min: { ...min, y: 0 }, max: { ...max, y: 0.12 } };
  const base = (building.stairLevel ?? 0) * WALL_BLOCK_HEIGHT;
  const height = isStairs(building.definitionId) ? 2 * WALL_BLOCK_HEIGHT
    : building.definitionId === 'furnace' ? 1.25 : 0.9;
  return { min: { ...min, y: base }, max: { ...max, y: base + height } };
}

/**
 * The nearest part along the ray. Bare ground (y = 0) hides anything behind
 * it, so a part past where the crosshair meets the ground is never picked.
 */
export function pickBuildingAlongRay(
  buildings: readonly BuildingState[], origin: Vec3, direction: Vec3, maxDistance: number,
): BuildingState | null {
  const ground = direction.y < -1e-9 && origin.y > 0 ? origin.y / -direction.y : Number.POSITIVE_INFINITY;
  let nearest = Math.min(maxDistance, ground + 0.05);
  let picked: BuildingState | null = null;
  for (const building of buildings) {
    const distance = rayBoxEntry(origin, direction, buildingPickBox(building), nearest);
    if (distance === null || distance >= nearest) continue;
    nearest = distance;
    picked = building;
  }
  return picked;
}
