import type { TemplePlatform } from './templeElevation';
import { platformContains } from './templeElevation';
import type { TileRect } from './templeParts';
import type { GameState, ResourceNodeState } from '../simulation/state';

/** An optional surface adventure, one region north of Elaris. Tiles and heights
 * are shared by terrain, movement, map and scenery. No temple reward is needed. */
export const SILVERFALL = {
  areaKey: '0,-1', name: 'Silverfall Heights', height: 6600,
  trailhead: { x: 62, y: 135 }, overlook: { x: 119, y: 66 },
  passage: { x: 124, y: 48 }, lake: { x: 112, y: 103, rx: 34, ry: 33 },
  gap: { x: 87, y: 50, w: 1, h: 4, recoverBelow: 5700 },
} as const;

const terraces: TemplePlatform[] = [
  { id: 'lower-terrace', x: 30, y: 94, w: 44, h: 25, bottom: 0, top: 2200, recoverToTop: true },
  { id: 'middle-terrace', x: 30, y: 66, w: 24, h: 28, bottom: 0, top: 4400, recoverToTop: true },
  { id: 'upper-terrace', x: 30, y: 42, w: 44, h: 24, bottom: 0, top: 6600, recoverToTop: true },
  { id: 'ruin-overlook', x: 104, y: 42, w: 28, h: 28, bottom: 0, top: 6600, recoverToTop: true },
  { id: 'falls-cliff', x: 91, y: 58, w: 9, h: 10, bottom: 0, top: 6600, recoverToTop: true },
  { id: 'aqueduct-west', x: 74, y: 50, w: 13, h: 4, bottom: 6250, top: 6600 },
  { id: 'aqueduct-east', x: 88, y: 50, w: 16, h: 4, bottom: 6250, top: 6600 },
];
type Join = { edge: 'north' | 'east' | 'south' | 'west'; min: number; max: number };
/** Worn ledge edges, quantized to a pixel. Stair mouths and the aqueduct
 * retain their exact straight joins so smoothing never introduces a gap. */
export function naturalContour(p: TemplePlatform, seed: number, joins: readonly Join[] = []): TemplePlatform {
  const outline: Array<{ x: number; y: number }> = [];
  const r = Math.min(6, p.w * .22, p.h * .23);
  const point = (x: number, y: number) => outline.push({ x: Math.round(x * 16) / 16, y: Math.round(y * 16) / 16 });
  const edge = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, name: string) => {
    const n = Math.max(4, Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5));
    for (let i = 0; i < n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      const coordinate = name === 'east' || name === 'west' ? y : x;
      const joined = joins.some(j => j.edge === name && coordinate >= j.min && coordinate <= j.max);
      const amount = joined ? 0 : Math.sin(t * Math.PI) ** 2 * (p.id === 'ruin-overlook' ? .65 : 3.6)
        * (.65 + .35 * Math.sin(t * Math.PI * 4 + seed));
      point(x + nx * amount, y + ny * amount);
    }
  };
  const corner = (cx: number, cy: number, start: number) => {
    for (let i = 0; i < 8; i++) { const a = (start + i * 90 / 8) * Math.PI / 180; point(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  };
  edge(p.x + r, p.y, p.x + p.w - r, p.y, 0, 1, 'north');
  corner(p.x + p.w - r, p.y + r, -90);
  edge(p.x + p.w, p.y + r, p.x + p.w, p.y + p.h - r, -1, 0, 'east');
  corner(p.x + p.w - r, p.y + p.h - r, 0);
  edge(p.x + p.w - r, p.y + p.h, p.x + r, p.y + p.h, 0, -1, 'south');
  corner(p.x + r, p.y + p.h - r, 90);
  edge(p.x, p.y + p.h - r, p.x, p.y + r, 1, 0, 'west');
  corner(p.x + r, p.y + r, 180);
  return { ...p, outline };
}
for (let i = 0; i < 5; i++) {
  const p = terraces[i]!;
  const joins: Join[] = p.id === 'lower-terrace' ? [{ edge: 'north', min: 33, max: 41 }, { edge: 'south', min: 58, max: 66 }]
    : p.id === 'middle-terrace' ? [{ edge: 'south', min: 33, max: 41 }, { edge: 'north', min: 42, max: 50 }]
    : p.id === 'upper-terrace' ? [{ edge: 'south', min: 42, max: 50 }, { edge: 'east', min: 48, max: 56 }]
    : p.id === 'falls-cliff' ? [{ edge: 'north', min: 92, max: 99 }, { edge: 'south', min: 92, max: 99 }] : [];
  // Keep the overlook's bridge landing square; its other sides remain curved.
  terraces[i] = p.id === 'ruin-overlook' ? naturalContour(p, i, [{ edge: 'west', min: 48, max: 56 }]) : naturalContour(p, i, joins);
}
for (const x of [76, 83, 92, 101]) for (const y of [50, 53]) terraces.push({
  id: `aqueduct-pier-${x}-${y}`, x, y, w: 1, h: 1, bottom: 0, top: 6250,
});
terraces.push(
  { id: 'ruin-column-west', x: 108, y: 55, w: 1, h: 1, bottom: 6600, top: 9900 },
  { id: 'ruin-column-east', x: 128, y: 64, w: 1, h: 1, bottom: 6600, top: 9200 },
);
for (const [id, x, y, base] of [['lower', 60, 119, 0], ['middle', 35, 94, 2200], ['upper', 44, 66, 4400]] as const) {
  for (let i = 0; i < 8; i++) terraces.push({ id: `${id}-stair-${i}`, x, y: y + 3.5 - i * .5,
    w: 4, h: .5, bottom: 0, top: base + (i + 1) * 275, stair: true, recoverToTop: true });
}
// Broken walls stand on the overlook. These are solid too, not decorative obstacles.
terraces.push(
  { id: 'ruin-wall-north', x: 109, y: 43, w: 10, h: 1, bottom: 6600, top: 9100 },
  { id: 'ruin-wall-east', x: 130, y: 50, w: 1, h: 13, bottom: 6600, top: 8500 },
);
export const SILVERFALL_PLATFORMS: readonly TemplePlatform[] = terraces;
// Low scree shelves soften the foot of each bluff. Quarter-block rises use
// ordinary step-up movement, so these visible slopes never bury the player's feet.
for (const p of terraces.slice(0, 5)) {
  const contour = p.outline!;
  for (let level = 1; level <= 4; level++) {
    const width = (5 - level) * .7;
    const outline = contour.map((v, i) => {
      const before = contour[(i + contour.length - 1) % contour.length]!, after = contour[(i + 1) % contour.length]!;
      const dx = after.x - before.x, dy = after.y - before.y, length = Math.hypot(dx, dy) || 1;
      return { x: Math.round((v.x + dy / length * width) * 16) / 16, y: Math.round((v.y - dx / length * width) * 16) / 16 };
    });
    const minX = Math.min(...outline.map(v => v.x)), minY = Math.min(...outline.map(v => v.y));
    terraces.push({ id: `talus-${p.id}-${level}`, x: minX, y: minY, w: Math.max(...outline.map(v => v.x)) - minX, h: Math.max(...outline.map(v => v.y)) - minY,
      bottom: 0, top: level * 275, stair: true, recoverToTop: true, outline });
  }
}
export const silverfallContains = (r: TileRect, x: number, y: number): boolean =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export function silverfallGroundBlocked(areaKey: string, clearings: readonly string[] | undefined, x: number, y: number): boolean {
  if (areaKey !== SILVERFALL.areaKey || clearings?.includes(`${Math.floor(x)},${Math.floor(y)}`)) return false;
  return SILVERFALL_PLATFORMS.some(p => p.bottom === 0 && platformContains(p, x, y));
}

/** Harvestable trees frame the lower trail without blocking its stairs. */
export function silverfallTrees(objects: GameState['gameBalance']['objects'], clearings?: readonly string[]): ResourceNodeState[] {
  return [[42, 126], [49, 131], [40, 138], [55, 143], [29, 126], [70, 134], [33, 133], [46, 144], [75, 128], [34, 142], [54, 126], [75, 138]]
    .filter(([x, y]) => !clearings?.includes(`${x},${y}`))
    .map(([x, y], i) => ({ id: `silverfall-tree-${i}`, kind: 'tree', x: x! * 16 + 8, y: y! * 16 + 8,
      hp: objects.tree.maxHp, maxHp: objects.tree.maxHp, respawnAtTick: null }));
}

export function isSilverfallReserved(areaKey: string, x: number, y: number, margin = 0): boolean {
  return areaKey === SILVERFALL.areaKey && x >= 26 - margin && x < 149 + margin && y >= 35 - margin && y < 145 + margin;
}

export function isSilverfallConstructionReserved(areaKey: string, x: number, y: number): boolean {
  return areaKey === SILVERFALL.areaKey && (SILVERFALL_PLATFORMS.some(p => platformContains(p, x + .5, y + .5))
    || silverfallContains(SILVERFALL.gap, x + .5, y + .5)
    || Math.hypot(x - SILVERFALL.trailhead.x, y - SILVERFALL.trailhead.y) < 4
    || (x >= 90 && x <= 102 && y >= 57 && y <= 77));
}

/** Continuous signed bank distance in tiles: negative is water. Broad coves
 * and smaller inlets shape the same shoreline used by the lake mesh. */
export function silverfallLakeDistance(x: number, y: number): number {
  const lake = SILVERFALL.lake, u = (x - lake.x) / lake.rx, v = (y - lake.y) / lake.ry;
  const a = Math.atan2(v, u);
  const shore = 1 + .075 * Math.sin(a * 3 + .4) - .05 * Math.cos(a * 5) + .025 * Math.sin(a * 9);
  const main = (Math.hypot(u, v) - shore) * 33;
  const pool = (Math.hypot((x - 96) / 7, (y - 71) / 9) - 1) * 7;
  const h = Math.max(0, Math.min(1, .5 + .5 * (pool - main) / 3));
  return pool * (1 - h) + main * h - 3 * h * (1 - h);
}

/** Authored lake includes a small plunge pool beneath the waterfall. */
export function silverfallTerrainAt(areaKey: string, x: number, y: number): 'ground' | 'shallow-water' | 'deep-water' | null {
  if (!isSilverfallReserved(areaKey, x, y)) return null;
  const distance = silverfallLakeDistance(x + .5, y + .5);
  // The overlook's stone foundation takes precedence over the northern shore.
  if (platformContains(SILVERFALL_PLATFORMS[3]!, x + .5, y + .5)) return 'ground';
  return distance < -3 ? 'deep-water' : distance <= 0 ? 'shallow-water' : 'ground';
}

const clippedCache = new WeakMap<readonly TemplePlatform[], WeakMap<readonly string[], readonly TemplePlatform[]>>();
function clipOutline(outline: NonNullable<TemplePlatform['outline']>, rect: TileRect): NonNullable<TemplePlatform['outline']> {
  let points = [...outline];
  for (const [axis, bound, direction] of [['x', rect.x, 1], ['x', rect.x + rect.w, -1], ['y', rect.y, 1], ['y', rect.y + rect.h, -1]] as const) {
    const input = points; points = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i]!, b = input[(i + 1) % input.length]!;
      const aIn = (a[axis] - bound) * direction >= 0, bIn = (b[axis] - bound) * direction >= 0;
      if (aIn) points.push(a);
      if (aIn !== bIn) { const t = (bound - a[axis]) / (b[axis] - a[axis]); points.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    }
  }
  return points;
}
/** Legacy homesteads keep their flat, dry plots. Clip new solids from those
 * plots as well as the lake; collision and drawing consume this same list. */
export function silverfallPlatforms(clearings?: readonly string[]): readonly TemplePlatform[] {
  return clipLandformPlatforms(SILVERFALL_PLATFORMS, clearings);
}

export function clipLandformPlatforms(platforms: readonly TemplePlatform[], clearings?: readonly string[]): readonly TemplePlatform[] {
  if (!clearings?.length) return platforms;
  let cache = clippedCache.get(platforms);
  if (!cache) { cache = new WeakMap(); clippedCache.set(platforms, cache); }
  const cached = cache.get(clearings); if (cached) return cached;
  const tiles = new Set(clearings);
  const result: TemplePlatform[] = [];
  for (const p of platforms) {
    const overlaps = clearings.some(key => { const [x, y] = key.split(',').map(Number);
      return x! < p.x + p.w && x! + 1 > p.x && y! < p.y + p.h && y! + 1 > p.y; });
    if (!overlaps) { result.push(p); continue; }
    // Half-tile rows retain the stair treads exactly. Merge equal spans
    // vertically so a legacy plot cannot turn a cliff into hundreds of draws.
    const spans: Array<{ x: number; y: number; w: number; h: number }> = [];
    const previous = new Map<string, (typeof spans)[number]>();
    const divisions = (start: number, length: number): number[] => {
      const points = [start];
      for (let half = Math.floor(start * 2) + 1; half / 2 < start + length; half++) points.push(half / 2);
      points.push(start + length); return points;
    };
    const xs = divisions(p.x, p.w), ys = divisions(p.y, p.h);
    for (let row = 0; row + 1 < ys.length; row++) {
      const y = ys[row]!, rowHeight = ys[row + 1]! - y;
      let start: number | null = null;
      for (let col = 0; col < xs.length; col++) {
        const x = xs[col]!;
        const keep = col + 1 < xs.length && !tiles.has(`${Math.floor((x + xs[col + 1]!) / 2)},${Math.floor(y + rowHeight / 2)}`);
        if (keep && start === null) start = x;
        if (!keep && start !== null) {
          const key = `${start}:${x - start}`, prior = previous.get(key);
          if (prior && prior.y + prior.h === y) prior.h += rowHeight;
          else { const span = { x: start, y, w: x - start, h: rowHeight }; spans.push(span); previous.set(key, span); }
          start = null;
        }
      }
    }
    for (const span of spans) {
      const outline = p.outline ? clipOutline(p.outline, span) : undefined;
      if (outline && outline.length < 3) continue;
      result.push({ ...p, ...span, ...(outline ? { outline } : {}), id: `${p.id}:${span.x}:${span.y}` });
    }
  }
  cache.set(clearings, result); return result;
}
