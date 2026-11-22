import { WORLD_TILES } from '../config/platform';
import type { AreaDescriptor } from '../simulation/state';
import { platformContains, type TemplePlatform } from './templeElevation';
import { naturalContour, clipLandformPlatforms } from './silverfall';
import { geographyHash, geographyWaterDistance, isWildernessArea } from './worldGeography';
import { isRoadPosition } from './roads';
import { townPrecinctForArea } from './townBuildings';
import { isRegionalLandmarkTileClear } from './regions';

export interface WildernessBluff { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly tiers: number; readonly rise: number }
type WildernessArea = Pick<AreaDescriptor, 'x' | 'y' | 'theme'> & { readonly landClearingTiles?: readonly string[] };
const cache = new Map<string, { bluffs: readonly WildernessBluff[]; platforms: readonly TemplePlatform[] }>();
function landforms(seed: number, area: WildernessArea) {
  const areaKey = `${area.x},${area.y}`, key = `${seed}:${areaKey}:${area.theme}`, old = cache.get(key); if (old) return old;
  const bluffs: WildernessBluff[] = [], platforms: TemplePlatform[] = [];
  if (!isWildernessArea(area)) return { bluffs, platforms };
  const precinct = townPrecinctForArea(areaKey), count = area.theme === 'mountain' ? 2 : 1;
  const corners = [[23, 19], [105, 108], [23, 108], [105, 19]] as const;
  const offset = Math.floor(geographyHash(seed ^ 0x8111, area.x, area.y) * 4);
  for (let candidate = 0; candidate < 4 && bluffs.length < count; candidate++) {
    const [x, y] = corners[(candidate + offset) % 4]!, w = 30, h = 33;
    let clear = true;
    for (let z = y - 3; z <= y + h + 5; z += 5) for (let px = x - 3; px <= x + w + 3; px += 5) {
      if (isRoadPosition(areaKey, px, z, 4) || isRegionalLandmarkTileClear(areaKey, px, z, 10)
        || (precinct.tilesWide && px >= precinct.tileX - 5 && px <= precinct.tileX + precinct.tilesWide + 5 && z >= precinct.tileY - 5 && z <= precinct.tileY + precinct.tilesHigh + 5)
        || geographyWaterDistance(seed, area.x * WORLD_TILES + px, area.y * WORLD_TILES + z) < 4) clear = false;
    }
    if (!clear) continue;
    const rise = area.theme === 'marsh' || area.theme === 'meadow' ? 1100 : 2200;
    const tiers = area.theme === 'mountain' ? 2 + Math.floor(geographyHash(seed ^ 0x8112, area.x, area.y) * 2) : 1;
    const id = `wild-bluff-${bluffs.length}`;
    bluffs.push({ id, x, y, w, h, tiers, rise });
    for (let tier = 0; tier < tiers; tier++) {
      const px = x + tier * 4, py = y + tier * 3, pw = w - tier * 8, ph = tier === 0 ? h : tier === 1 ? 20 : 10;
      const top = (tier + 1) * rise;
      platforms.push(naturalContour({ id: `${id}-tier-${tier}`, x: px, y: py, w: pw, h: ph, bottom: 0, top, recoverToTop: true }, candidate + tier,
        [{ edge: 'south', min: x + 11, max: x + 19 }]));
      const steps = rise / 275, stairX = x + 13, stairY = py + ph;
      for (let i = 0; i < steps; i++) platforms.push({ id: `${id}-steps-${tier}-${i}`, x: stairX, y: stairY + (steps - 1 - i) * .5,
        w: 4, h: .5, bottom: 0, top: tier * rise + (i + 1) * 275, stair: true, recoverToTop: true });
    }
  }
  const result = { bluffs, platforms };
  if (cache.size > 256) cache.delete(cache.keys().next().value!);
  cache.set(key, result); return result;
}
export const wildernessBluffs = (seed: number, area: WildernessArea): readonly WildernessBluff[] => landforms(seed, area).bluffs;
export const wildernessPlatforms = (seed: number, area: WildernessArea): readonly TemplePlatform[] => clipLandformPlatforms(landforms(seed, area).platforms, area.landClearingTiles);
export function wildernessReserved(seed: number, area: WildernessArea, x: number, y: number, margin = 2): boolean {
  return wildernessBluffs(seed, area).some(p => x >= p.x - margin && x <= p.x + p.w + margin && y >= p.y - margin && y <= p.y + p.h + 4 + margin);
}
export function wildernessGroundBlocked(seed: number, area: WildernessArea, x: number, y: number): boolean {
  return wildernessPlatforms(seed, area).some(p => platformContains(p, x, y));
}
