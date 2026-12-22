import { WORLD_TILES } from '../config/platform';
import { WORLD_BOUNDS } from './world';

/**
 * The snow globe's shape (snow-globe-plan.md). The world is a square with
 * rounded corners: tiles past the curve are the rim (impassable rock in
 * `terrainAt`), and presentation places the glass from the same numbers.
 *
 * Units are tiles. Areas lie on the scene's x (east) and z (south) axes,
 * matching each area's local tile x and y.
 */

/**
 * Corner radius of the rounded world outline. Gentle on purpose (agreed
 * 2026-12-20): the Earth ziggurat fills most of its corner area, and every
 * temple must stay whole. `tests/unit/globeRim.test.ts` guards the footprints.
 */
export const GLOBE_CORNER_RADIUS_TILES = 44;
/** The drift floor between the farthest land and the foot of the glass. */
export const GLOBE_RIM_GAP_TILES = 24;
/**
 * How far above the ground the glass sphere's centre sits. Above zero, the
 * glass bulges outward above the rim, as a real globe does over its base.
 */
export const GLOBE_CENTRE_HEIGHT_TILES = 240;

/** Half the width of the square world, in tiles (560 for a 7×7 world). */
export function worldHalfSpanTiles(): number {
  return (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX + 1) * WORLD_TILES / 2;
}

/** Distance from the world's centre to where the glass meets the ground. */
export function globeGroundRadiusTiles(): number {
  const inner = worldHalfSpanTiles() - GLOBE_CORNER_RADIUS_TILES;
  return Math.hypot(inner, inner) + GLOBE_CORNER_RADIUS_TILES + GLOBE_RIM_GAP_TILES;
}

/** Radius of the glass sphere. */
export function globeGlassRadiusTiles(): number {
  return Math.hypot(globeGroundRadiusTiles(), GLOBE_CENTRE_HEIGHT_TILES);
}

/** The world's centre in one area's local tile frame. */
export function globeCentreInAreaTiles(areaX: number, areaY: number): { x: number; y: number } {
  const centreX = (WORLD_BOUNDS.minX + WORLD_BOUNDS.maxX + 1) * WORLD_TILES / 2;
  const centreY = (WORLD_BOUNDS.minY + WORLD_BOUNDS.maxY + 1) * WORLD_TILES / 2;
  return { x: centreX - areaX * WORLD_TILES, y: centreY - areaY * WORLD_TILES };
}

/**
 * How far a tile lies past the rounded corner's curve, in tiles; 0 or less is
 * land. Only the four corner areas' own tiles can be cut. Areas outside the world (temple
 * and cave instances live there) are never rim.
 */
export function globeRimDepthTiles(areaX: number, areaY: number, tileX: number, tileY: number): number {
  if (areaX < WORLD_BOUNDS.minX || areaX > WORLD_BOUNDS.maxX || areaY < WORLD_BOUNDS.minY || areaY > WORLD_BOUNDS.maxY) return -Infinity;
  // Only the area's own tiles: a tile index past its border belongs to a neighbour.
  if (tileX < 0 || tileY < 0 || tileX >= WORLD_TILES || tileY >= WORLD_TILES) return -Infinity;
  const centre = globeCentreInAreaTiles(areaX, areaY);
  const inner = worldHalfSpanTiles() - GLOBE_CORNER_RADIUS_TILES;
  const qx = Math.abs(tileX + .5 - centre.x) - inner;
  const qy = Math.abs(tileY + .5 - centre.y) - inner;
  if (qx <= 0 || qy <= 0) return -Infinity;
  return Math.hypot(qx, qy) - GLOBE_CORNER_RADIUS_TILES;
}

/** True for a tile past the rounded corner: the rim, not land. */
export function isBeyondGlobeRim(areaX: number, areaY: number, tileX: number, tileY: number): boolean {
  return globeRimDepthTiles(areaX, areaY, tileX, tileY) > 0;
}

/** Every rim tile of one area as `x,y` (empty unless it is a corner area). */
export function globeRimTiles(areaX: number, areaY: number): string[] {
  const tiles: string[] = [];
  for (let y = 0; y < WORLD_TILES; y += 1) {
    for (let x = 0; x < WORLD_TILES; x += 1) if (isBeyondGlobeRim(areaX, areaY, x, y)) tiles.push(`${x},${y}`);
  }
  return tiles;
}
