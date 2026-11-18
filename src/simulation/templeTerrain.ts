import {
  TEMPLE_EXTERIOR_CLEAR, TEMPLES, WATER_CAUSEWAY, WATER_ISLAND, WATER_LAKE,
  type TempleLayout,
} from '../content/temples';
import { WORLD_TILES } from '../config/platform';
import { EARTH_EXTERIOR, earthExteriorSolidTile } from '../content/earthTempleExterior';

/**
 * Static terrain for the elemental temples, read by landscape.ts so collision,
 * the renderer's terrain pass and every other terrain reader agree.
 *
 * Instance areas: floors are ground, chasms are deep water (Levitation crosses
 * them, a bridge part covers them), everything else is rock wall.
 * Exterior corners: the door approach is kept dry, and the Water corner gets
 * its lake (the deep-water mask matching ChatGPT's lake art).
 */
type Kind = 'ground' | 'deep-water' | 'rock-wall';
const GROUND = 0, CHASM = 1, WALL = 2;
const grids = new WeakMap<TempleLayout, Uint8Array>();

function layoutGrid(layout: TempleLayout): Uint8Array {
  let grid = grids.get(layout);
  if (grid) return grid;
  grid = new Uint8Array(WORLD_TILES * WORLD_TILES).fill(WALL);
  const paint = (rect: { x: number; y: number; w: number; h: number }, value: number) => {
    for (let y = Math.max(0, rect.y); y < Math.min(WORLD_TILES, rect.y + rect.h); y++)
      for (let x = Math.max(0, rect.x); x < Math.min(WORLD_TILES, rect.x + rect.w); x++) grid![y * WORLD_TILES + x] = value;
  };
  for (const rect of layout.floors) paint(rect, GROUND);
  for (const rect of layout.walls) paint(rect, WALL);
  for (const rect of layout.chasms) paint(rect, CHASM);
  grids.set(layout, grid);
  return grid;
}

export function templeLayoutTerrain(layout: TempleLayout, tileX: number, tileY: number): Kind {
  if (tileX < 0 || tileY < 0 || tileX >= WORLD_TILES || tileY >= WORLD_TILES) return 'rock-wall';
  const value = layoutGrid(layout)[tileY * WORLD_TILES + tileX];
  return value === GROUND ? 'ground' : value === CHASM ? 'deep-water' : 'rock-wall';
}

const instanceLayouts = new Map(TEMPLES.map(temple => [`${temple.instance.x},${temple.instance.y}`, temple]));
const exteriors = new Map(TEMPLES.map(temple => [temple.areaKey, temple]));

/** Terrain owned by a temple at this area tile, or null when the temples have no say. */
export function templeTerrainAt(areaKey: string, tileX: number, tileY: number): Kind | null {
  const instance = instanceLayouts.get(areaKey);
  if (instance) return instance.layout ? templeLayoutTerrain(instance.layout, tileX, tileY) : 'rock-wall';
  const exterior = exteriors.get(areaKey);
  if (!exterior) return null;
  const inside = (rect: { x: number; y: number; w: number; h: number }) =>
    tileX >= rect.x && tileX < rect.x + rect.w && tileY >= rect.y && tileY < rect.y + rect.h;
  if(exterior.id==='earth') {
    if(earthExteriorSolidTile(tileX,tileY))return 'rock-wall';
    return inside(EARTH_EXTERIOR.approach)?'ground':null;
  }
  if (exterior.gate === 'water-lake') {
    if (inside(WATER_ISLAND) || inside(WATER_CAUSEWAY)) return 'ground';
    const dx = tileX + .5 - WATER_LAKE.centerX, dy = tileY + .5 - WATER_LAKE.centerY;
    if (dx * dx + dy * dy <= WATER_LAKE.radius * WATER_LAKE.radius) return 'deep-water';
  }
  return inside(TEMPLE_EXTERIOR_CLEAR) ? 'ground' : null;
}
