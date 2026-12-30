import { TILE_SIZE, WORLD_TILES } from '../config/platform';
import { isDungeonApproach } from '../content/dungeons';
import { isRoadPosition } from '../content/roads';
import { townPrecinctForArea } from '../content/townBuildings';
import { wildernessReserved } from '../content/wildernessLandforms';
import type { AreaActivationPreview } from './areas';
import { effectiveBuildingDimensions } from './buildingGeometry';
import { giantObjectReserved } from './giantObjects';
import { terrainAt } from './landscape';
import { areaSites, areaVault, siteOverlapsRect } from './sites';

import type { MillPlot } from '../content/verdantMill';

// Tile centres. A 13 × 11 reservation covers the 5.9-radius vertical rotor,
// gallery, axle, door and sacks. Freeze this choice on activation, never per frame.
export function millOptions(seed: number, snapshot: AreaActivationPreview, both = true, occupant?: { x: number; y: number }) {
  const area = snapshot.currentArea;
  if (area.key !== '1,0') throw Error('Expected Verdant Reach');
  const precinct = townPrecinctForArea(area.key);
  const sites = [...areaSites(seed, area, Number.MAX_SAFE_INTEGER), areaVault(seed, area)];
  const cleared = new Set(area.landClearingTiles);
  const blocks = snapshot.buildings.map(b => ({ ...effectiveBuildingDimensions(b), tileX: b.tileX, tileY: b.tileY }));
  const low = snapshot.resourceNodes.filter(p => p.kind === 'plant' || p.kind === 'berry-bush');
  const points = [...snapshot.resourceNodes.filter(p => p.kind !== 'plant' && p.kind !== 'berry-bush'), ...snapshot.containers,
    ...snapshot.groundDrops, ...snapshot.raiders, ...snapshot.wildCreatures,
    ...snapshot.wildCreatures.map(c => ({ x: c.homeX, y: c.homeY }))];
  const obstacles = occupant ? [...points, occupant] : points;
  const checked = new Map<number, boolean>();
  function free(x: number, z: number) {
    const key = x + z * WORLD_TILES;
    if (!checked.has(key)) checked.set(key, !cleared.has(x + ',' + z)
      && !isRoadPosition(area.key, x + .5, z + .5, 1)
      && !isDungeonApproach(area.key, x, z, 2)
      && !wildernessReserved(seed, area, x, z)
      && !giantObjectReserved(seed, area, x, z)
      && terrainAt(seed, area, x, z) === 'ground');
    return checked.get(key);
  }
  function fits(x: number, z: number) {
    // Keep low growth outside the 2.95 gallery plus harvesting room. The
    // lowest sail tip is above 2.3 tiles, even at the bottom of the sweep.
    if (low.some(p => Math.hypot(p.x / TILE_SIZE - x - .5, p.y / TILE_SIZE - z - .5) < 4.25)) return false;
    if (obstacles.some(p => Math.abs(Math.floor(p.x / TILE_SIZE) - x) <= 6 &&
        Math.abs(Math.floor(p.y / TILE_SIZE) - z) <= 5)) return false;
    if ([precinct, ...blocks].some(b => b.tileX <= x + 6 && b.tileX + b.tilesWide > x - 6 &&
        b.tileY <= z + 5 && b.tileY + b.tilesHigh > z - 5)) return false;
    if (sites.some(s => s && siteOverlapsRect(s, x - 6, z - 5, 13, 11))) return false;
    for (let i = x - 6; i <= x + 6; i++) for (let j = z - 5; j <= z + 5; j++) {
      if (!free(i, j)) return false;
    }
    return true;
  }
  function first(facing: 1 | -1): MillPlot | null {
    // Prefer a small angle off the west road for narrow portrait views.
    for (let radius = 0; radius <= 35; radius++) for (let dz = 0; dz <= Math.min(Math.floor(radius / 3), 6); dz++) {
      const z = 85 - facing * (9 + dz), x = 39 - (radius - 3 * dz);
      if (x >= 22 && fits(x, z)) return { x: x + .5, z: z + .5, facing };
    }
    return null;
  }
  const north = first(1);
  return { north, south: both || !north ? first(-1) : null };
}
