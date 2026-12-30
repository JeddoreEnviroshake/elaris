import { WORLD_TILES } from '../config/platform';
import { coordinateHash } from '../simulation/biomes';
import { isWithinWorldBounds, WORLD_BOUNDS } from './world';

export interface GeographyArea { x: number; y: number; key?: string; theme?: string; landClearingTiles?: readonly string[] }
const preserved = [[0, 0], [0, -1], [-3, -3], [3, -3], [-3, 3], [3, 3]] as const;
export const smoothGeography = (v: number): number => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
export function geographyHash(seed: number, x: number, y: number): number {
  let n = (seed ^ Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0;
  n = Math.imul(n ^ n >>> 16, 2246822507); n = Math.imul(n ^ n >>> 13, 3266489909);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
export function isWildernessArea(area: GeographyArea): boolean {
  return isWithinWorldBounds(area.x, area.y) && !preserved.some(([x, y]) => x === area.x && y === area.y);
}
/** Existing hero areas retain their geography, with a world-space transition
 * outside them. Sampling an edge from either region gives the same value. */
export function geographyInfluence(gx: number, gy: number): number {
  let distance = Infinity;
  for (const [x, y] of preserved) distance = Math.min(distance,
    Math.max(0, x * WORLD_TILES - gx, gx - (x + 1) * WORLD_TILES, y * WORLD_TILES - gy, gy - (y + 1) * WORLD_TILES));
  const edge = Math.min(gx - WORLD_BOUNDS.minX * WORLD_TILES, (WORLD_BOUNDS.maxX + 1) * WORLD_TILES - gx,
    gy - WORLD_BOUNDS.minY * WORLD_TILES, (WORLD_BOUNDS.maxY + 1) * WORLD_TILES - gy);
  return smoothGeography(distance / 64) * smoothGeography(edge / 32);
}

export function geographyRiver(seed: number, gx: number, gy: number) {
  const band = Math.round((gx - 56) / (WORLD_TILES * 3));
  const phase = coordinateHash(seed ^ 0x5249_5645, band, 0) * Math.PI * 2;
  const oldCenter = 56 + band * WORLD_TILES * 3 + Math.sin(gy / 31 + phase) * 3.1 + Math.sin(gy / 73 - phase * .6) * 2.2;
  const oldWidth = 2.25 + coordinateHash(seed ^ 0x5749_4454, band, Math.floor(gy / 48)) * 1.35;
  const influence = geographyInfluence(gx, gy);
  const center = 56 + band * WORLD_TILES * 3 + Math.sin(gy / 83 + phase) * 23 + Math.sin(gy / 37 - phase) * 8;
  const width = 4.3 + (Math.sin(gy / 59 + phase) * .5 + .5) * 2.5;
  const centerX = oldCenter + (center - oldCenter) * influence, halfWidth = oldWidth + (width - oldWidth) * influence;
  return { band, centerX, halfWidth, distance: Math.abs(gx + .5 - centerX) };
}

interface Lake { x: number; y: number; rx: number; ry: number; phase: number; extra: boolean }
const lakes = new Map<string, readonly Lake[]>();
function lakesNear(seed: number, gx: number, gy: number): readonly Lake[] {
  const cx = Math.floor(gx / 320), cy = Math.floor(gy / 320), key = `${seed}:${cx}:${cy}`;
  const cached = lakes.get(key); if (cached) return cached;
  const result: Lake[] = [];
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
    if (coordinateHash(seed ^ 0x4c41_4b45, x, y) >= .57) {
      const signedRadius = 25 + coordinateHash(seed ^ 0x4c52_4144, x, y) * 31;
      const rx = Math.max(.25, Math.abs(signedRadius));
      result.push({ x: (x + .18 + coordinateHash(seed ^ 0x4c58_504f, x, y) * .64) * 320,
        y: (y + .18 + coordinateHash(seed ^ 0x4c59_504f, y, x) * .64) * 320,
        rx, ry: Math.max(.25, Math.abs(signedRadius * (.68 + coordinateHash(seed ^ 0x4c41_5350, y, x) * .58))), phase: geographyHash(seed, x, y) * 6, extra: false });
    }
    if (geographyHash(seed ^ 0x51a7, x, y) > .40) {
      const rx = 35 + geographyHash(seed ^ 0x51a8, x, y) * 28;
      result.push({ x: (x + .22 + geographyHash(seed ^ 0x51a9, x, y) * .56) * 320,
        y: (y + .22 + geographyHash(seed ^ 0x51aa, x, y) * .56) * 320,
        rx, ry: rx * (.75 + geographyHash(seed ^ 0x51ab, x, y) * .5), phase: geographyHash(seed, y, x) * 6, extra: true });
    }
  }
  if (lakes.size > 256) lakes.delete(lakes.keys().next().value!);
  lakes.set(key, result); return result;
}

export function geographyWaterDistance(seed: number, gx: number, gy: number): number {
  const river = geographyRiver(seed, gx - .5, gy - .5);
  let best = Math.min(32, river.distance - river.halfWidth);
  const influence = geographyInfluence(gx, gy);
  for (const lake of lakesNear(seed, gx, gy)) {
    // The original starter terrain deliberately had no procedural lakes.
    if (!lake.extra && gx >= 0 && gx < WORLD_TILES && gy >= 0 && gy < WORLD_TILES) continue;
    if (Math.abs(gx - lake.x) > lake.rx * 1.15 + 4 || Math.abs(gy - lake.y) > lake.ry * 1.15 + 4) continue;
    if (lake.extra && (1 - influence) * 180 > Math.min(lake.rx, lake.ry) + 4) continue;
    const u = (gx - lake.x) / lake.rx, v = (gy - lake.y) / lake.ry;
    const a = Math.atan2(v, u), shore = 1 + influence * (.065 * Math.sin(a * 3 + lake.phase) + .035 * Math.cos(a * 7 - lake.phase));
    const distance = (Math.hypot(u, v) - shore) * Math.min(lake.rx, lake.ry) + (lake.extra ? (1 - influence) * 180 : 0);
    best = Math.min(best, distance);
  }
  return best;
}

function noise(seed: number, x: number, y: number, scale: number): number {
  const fx = x / scale, fy = y / scale, ix = Math.floor(fx), iy = Math.floor(fy);
  const u = smoothGeography(fx - ix), v = smoothGeography(fy - iy);
  const a = geographyHash(seed, ix, iy), b = geographyHash(seed, ix + 1, iy), c = geographyHash(seed, ix, iy + 1), d = geographyHash(seed, ix + 1, iy + 1);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
/** Broad continuous hills and long ridges, independent of the current region. */
export function geographyHeight(seed: number, gx: number, gy: number): number {
  const broad = noise(seed ^ 0x71a1, gx, gy, 115), detail = noise(seed ^ 0x71a2, gx, gy, 39);
  const ridge = 1 - Math.abs(Math.sin(gx / 96 + gy / 230 + noise(seed, gx, gy, 180) * 2.6));
  const height = Math.max(0, broad * .62 + detail * .14 + ridge * .24 - .29);
  return Math.min(3.95, height * height * 11);
}
