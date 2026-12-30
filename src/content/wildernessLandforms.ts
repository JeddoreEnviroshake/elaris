import { WORLD_TILES } from '../config/platform';
import { MILL_RADIUS } from './verdantMill';
import type { AreaDescriptor } from '../simulation/state';
import { platformContains, type TemplePlatform } from './templeElevation';
import { naturalContour, clipLandformPlatforms } from './silverfall';
import { geographyHash, geographyWaterDistance, isWildernessArea } from './worldGeography';
import { isRoadPosition } from './roads';
import { townPrecinctForArea } from './townBuildings';
import { isRegionalLandmarkTileClear } from './regions';
import { HIGHLAND_TRIAL_AREA, HIGHLAND_FORMATIONS, highlandPlatforms, type HighlandFormationKind } from './highlandFormations';
import { hasRegionalHighlands, regionalHighlandPlan, regionalHighlandPlatforms } from './regionalHighlands';
import { cinderQuarryPlan, quarryPlatforms, quarryReserved } from './cinderpostQuarry';

export interface WildernessBluff { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly tiers: number; readonly rise: number; readonly formation?: HighlandFormationKind; readonly landmark?: 'cinder-quarry' }
type WildernessArea = Pick<AreaDescriptor, 'x' | 'y' | 'theme' | 'verdantMill'> & { readonly landClearingTiles?: readonly string[] };
const cache = new Map<string, { bluffs: readonly WildernessBluff[]; platforms: readonly TemplePlatform[] }>();
function landforms(seed: number, area: WildernessArea) {
  const areaKey = `${area.x},${area.y}`, key = `${seed}:${areaKey}:${area.theme}`, old = cache.get(key); if (old) return old;
  const bluffs: WildernessBluff[] = [], platforms: TemplePlatform[] = [];
  if (!isWildernessArea(area)) return { bluffs, platforms };
  if (hasRegionalHighlands(area)) {
    const plan = regionalHighlandPlan(seed, area);
    bluffs.push(...plan.plots.map(p => ({ ...p, tiers: HIGHLAND_FORMATIONS.find(f => f.kind === p.formation)!.layers.length,
      rise: Math.round(2200 * p.variant.heightScale) })));
    const quarry = areaKey === '-3,0' ? cinderQuarryPlan(seed) : null;
    if (quarry) bluffs.push({ id: 'cinder-quarry', ...quarry, tiers: 2, rise: 2200, landmark: 'cinder-quarry' });
    let generated: readonly TemplePlatform[] | undefined;
    const result = { bluffs, get platforms() { return generated ??= [...plan.plots.flatMap(p => [...regionalHighlandPlatforms(p)]), ...(quarry ? quarryPlatforms(quarry) : [])]; } };
    if (cache.size >= 256) cache.delete(cache.keys().next().value!);
    cache.set(key, result); return result;
  }
  if (areaKey === HIGHLAND_TRIAL_AREA) {
    const precinct = townPrecinctForArea(areaKey);
    // Summed-area mask makes a dense plot search cheap. It checks every tile,
    // including the stair apron, rather than sampling over a narrow stream.
    const stride = WORLD_TILES + 1, blocked = new Int32Array(stride * stride);
    for (let z = 0; z < WORLD_TILES; z++) for (let px = 0; px < WORLD_TILES; px++) {
      const invalid = isRoadPosition(areaKey, px, z, 3)
        || (px >= precinct.tileX - 4 && px <= precinct.tileX + precinct.tilesWide + 4
          && z >= precinct.tileY - 4 && z <= precinct.tileY + precinct.tilesHigh + 4)
        || geographyWaterDistance(seed, area.x * WORLD_TILES + px, area.y * WORLD_TILES + z) < 3;
      const i = (z + 1) * stride + px + 1;
      blocked[i] = Number(invalid) + blocked[i - 1]! + blocked[i - stride]! - blocked[i - stride - 1]!;
    }
    const clear = (x: number, y: number, w: number, h: number) => {
      const left = Math.floor(x - 2), right = Math.ceil(x + w + 2), top = Math.floor(y - 2), bottom = Math.ceil(y + h + 6);
      return blocked[bottom * stride + right]! - blocked[top * stride + right]!
        - blocked[bottom * stride + left]! + blocked[top * stride + left]! === 0;
    };
    const preferred = [16, 108, 40, 116, 8, 96].flatMap(y => [96, 8, 112, 20, 64].map(x => ({ x, y })));
    const candidates = [...preferred];
    for (let y = 6; y < 140; y += 4) for (let x = 6; x < 140; x += 4) candidates.push({ x, y });
    type Plot = { x: number; y: number; w: number; h: number };
    // Backtracking prevents the first ridge taking the mesa's only dry plot.
    // Crowded watery seeds can use the same silhouettes at a smaller footprint.
    for (const scale of [1, .85, .7]) {
      const choices = HIGHLAND_FORMATIONS.map(p => candidates.map(c => ({ ...c, w: p.w * scale, h: p.h * scale }))
        .filter(c => c.x + c.w <= 153 && c.y + c.h + 6 <= 154 && clear(c.x, c.y, c.w, c.h)));
      const chosen: Plot[] = [];
      const place = (index: number): boolean => {
        if (index === choices.length) return true;
        for (const c of choices[index]!) {
          if (chosen.some(b => c.x < b.x + b.w + 5 && c.x + c.w + 5 > b.x
            && c.y < b.y + b.h + 10 && c.y + c.h + 10 > b.y)) continue;
          chosen.push(c); if (place(index + 1)) return true; chosen.pop();
        }
        return false;
      };
      if (!place(0)) continue;
      HIGHLAND_FORMATIONS.forEach((profile, i) => {
        const p = chosen[i]!;
        bluffs.push({ id: `highland-${profile.kind}`, ...p, tiers: profile.layers.length, rise: 2200, formation: profile.kind });
        platforms.push(...highlandPlatforms(profile, p.x, p.y).map(s => ({ ...s,
          x: p.x + (s.x - p.x) * scale, y: p.y + (s.y - p.y) * scale, w: s.w * scale, h: s.h * scale,
          ...(s.outline ? { outline: s.outline.map(v => ({ x: p.x + (v.x - p.x) * scale, y: p.y + (v.y - p.y) * scale })) } : {}),
          ...(s.surfacePlane ? { surfacePlane: [s.surfacePlane[0] / scale, s.surfacePlane[1] / scale,
            s.surfacePlane[2] + (s.surfacePlane[0] * p.x + s.surfacePlane[1] * p.y) * (1 - 1 / scale)] as const } : {}),
        })));
      });
      break;
    }
    const result = { bluffs, platforms }; cache.set(key, result); return result;
  }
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
  if (wildernessBluffs(seed, area).some(p => x >= p.x - margin && x <= p.x + p.w + margin && y >= p.y - margin && y <= p.y + p.h + 4 + margin)) return true;
  const quarry = area.x === -3 && area.y === 0 ? cinderQuarryPlan(seed) : null;
  return !!quarry && quarryReserved(quarry, x, y, margin);
}
export function wildernessGroundBlocked(seed: number, area: WildernessArea, x: number, y: number): boolean {
  const mill = area.verdantMill;
  if (mill && (x - mill.tileX - .5) ** 2 + (y - mill.tileY - .5) ** 2 <= MILL_RADIUS ** 2) return true;
  return wildernessPlatforms(seed, area).some(p => platformContains(p, x, y));
}
