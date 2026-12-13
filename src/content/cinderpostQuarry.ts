import { geographyHash, geographyWaterDistance } from './worldGeography';
import { regionalHighlandPlan } from './regionalHighlands';
import { isRoadPosition } from './roads';
import { townPrecinctForArea } from './townBuildings';
import type { ClimbPoint } from './facetedLandform';
import type { TemplePlatform } from './templeElevation';

export const CINDER_QUARRY_AREA = '-3,0';
export const CINDER_QUARRY_NAME = 'Old Cinder Quarry';
export const CINDER_QUARRY_PREFIX = 'cinder-quarry-';
export interface CinderQuarryPlan {
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  readonly scale: number; readonly face: 'north' | 'south';
  readonly entry: { x: number; y: number };
  readonly road: { x: number; y: number };
}
const cache = new Map<number, CinderQuarryPlan | null>();
export function cinderQuarryPlan(seed: number): CinderQuarryPlan | null {
  if (cache.has(seed)) return cache.get(seed)!;
  const mountains = regionalHighlandPlan(seed, { x: -3, y: 0, theme: 'mountain' }).plots;
  const precinct = townPrecinctForArea(CINDER_QUARRY_AREA);
  const occupied = (x: number, y: number, margin: number) => mountains.some(p => x >= p.x - margin && x <= p.x + p.w + margin && y >= p.y - margin && y <= p.y + p.h + margin)
    || (x >= precinct.tileX - margin && x <= precinct.tileX + precinct.tilesWide + margin && y >= precinct.tileY - margin && y <= precinct.tileY + precinct.tilesHigh + margin);
  const stride = 161, mask = new Int32Array(stride * stride);
  for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) {
    const invalid = occupied(x, y, 3) || isRoadPosition(CINDER_QUARRY_AREA, x, y, 2)
      || geographyWaterDistance(seed, -480 + x, y) < 3;
    const at = (y + 1) * stride + x + 1;
    mask[at] = Number(invalid) + mask[at - 1]! + mask[at - stride]! - mask[at - stride - 1]!;
  }
  const boxClear = (x: number, y: number, w: number, h: number) => {
    const l = Math.floor(x - 2), r = Math.ceil(x + w + 2), t = Math.floor(y - 2), b = Math.ceil(y + h + 2);
    return mask[b * stride + r]! - mask[t * stride + r]! - mask[b * stride + l]! + mask[t * stride + l]! === 0;
  };
  let result: CinderQuarryPlan | null = null;
  for (const scale of [1, .85, .7, .55]) {
    const w = 26 * scale, h = 28 * scale, choices: Array<{ plan: CinderQuarryPlan; rank: number }> = [];
    for (let y = 8; y + h < 152; y += 4) for (let x = 8; x + w < 152; x += 4) {
      if (y + h > 78 && y < 92) continue;
      const face = y < 85 ? 'south' : 'north';
      const entry = { x: x + 4 * scale, y: face === 'south' ? y + h : y };
      if (!boxClear(x, y, w, h)) continue;
      let clear = true;
      // The approach is a real dry corridor to the existing trade road. Its
      // last few tiles deliberately meet that road, rather than ending nearby.
      for (let py = Math.min(entry.y, 85); py <= Math.max(entry.y, 85) && clear; py++)
        for (const px of [entry.x - 1.5, entry.x, entry.x + 1.5]) {
          if (occupied(px, py, 2) || geographyWaterDistance(seed, -480 + px, py) < 2.5) { clear = false; break; }
        }
      if (!clear) continue;
      const nearMountain = Math.min(...mountains.map(p => Math.hypot(Math.max(p.x - x - w, 0, x - p.x - p.w), Math.max(p.y - y - h, 0, y - p.y - p.h))), 40);
      choices.push({ plan: { x, y, w, h, scale, face, entry, road: { x: entry.x, y: 85 } },
        rank: Math.abs(entry.y - 85) + nearMountain * .3 + geographyHash(seed ^ 0x510e, x, y) * 2 });
    }
    choices.sort((a, b) => a.rank - b.rank);
    if (choices[0]) { result = choices[0].plan; break; }
  }
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(seed, result); return result;
}

export function quarryPoint(plan: CinderQuarryPlan, x: number, y: number): { x: number; y: number } {
  return { x: plan.x + x * plan.scale, y: plan.y + (plan.face === 'south' ? y : 28 - y) * plan.scale };
}
export function quarryReserved(plan: CinderQuarryPlan, x: number, y: number, margin = 0): boolean {
  return x >= plan.x - margin && x <= plan.x + plan.w + margin && y >= plan.y - margin && y <= plan.y + plan.h + margin
    || Math.abs(x - plan.entry.x) <= 1.8 + margin && y >= Math.min(plan.entry.y, 85) - margin && y <= Math.max(plan.entry.y, 85) + margin;
}

export function quarryClimb(plan: CinderQuarryPlan): readonly ClimbPoint[] {
  return [
    { ...plan.road, height: 0 }, { ...plan.entry, height: 0 },
    ...[{ x: 4, y: 25, height: 0 }, { x: 4, y: 19, height: 2200 },
      { x: 4, y: 13, height: 2200 }, { x: 4, y: 7, height: 4400 },
      { x: 10, y: 6, height: 4400 }, { x: 18.7, y: 6.3, height: 4400 }]
      .map(p => ({ ...quarryPoint(plan, p.x, p.y), height: p.height })),
  ];
}

/** Solid quarry faces and structural timber, shared by art, movement and maps.
 * Existing cleared plots are clipped by the same code as natural landforms. */
export function quarryPlatforms(plan: CinderQuarryPlan): readonly TemplePlatform[] {
  const parts: TemplePlatform[] = [];
  const rect = (id: string, x: number, y: number, w: number, h: number, top: number, bottom = 0, recoverToTop = true) => {
    const a = quarryPoint(plan, x, y), b = quarryPoint(plan, x + w, y + h);
    parts.push({ id: `${CINDER_QUARRY_PREFIX}${id}`, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y),
      top, bottom, recoverToTop, outline: [quarryPoint(plan, x, y), quarryPoint(plan, x + w, y), quarryPoint(plan, x + w, y + h), quarryPoint(plan, x, y + h)] });
  };
  rect('cut-north', 6, 3, 18, 6, 4400);
  rect('bench-west', 2, 13, 4, 6, 2200);
  rect('rim-west', 2, 3, 4, 4, 4400);
  rect('bench-east', 22, 9, 3, 11, 3300);
  const ramp = (id: string, y0: number, y1: number, low: number, high: number) => {
    const local = [{ x: 2, y: y0, height: high }, { x: 6, y: y0, height: high },
      { x: 6, y: y1, height: low }, { x: 2, y: y1, height: low }];
    for (const indices of [[0, 1, 2], [0, 2, 3]]) {
      const points = indices.map(i => ({ ...quarryPoint(plan, local[i]!.x, local[i]!.y), height: local[i]!.height }));
      const a = points[0]!, c = points[2]!;
      const sy = (c.height - a.height) / (c.y - a.y), offset = a.height - sy * a.y;
      const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y));
      parts.push({ id: `${CINDER_QUARRY_PREFIX}${id}-${indices[1]}`, x, y, w: 4 * plan.scale, h: (y1 - y0) * plan.scale,
        top: high, bottom: 0, recoverToTop: true, outline: points.map(p => ({ x: p.x, y: p.y })), surfacePlane: [0, sy, offset], surfaceTrail: true });
    }
  };
  ramp('ramp-low', 19, 25, 0, 2200); ramp('ramp-high', 7, 13, 2200, 4400);
  // An open ruined lookout/hoist on the rim. The high boom leaves headroom.
  for (const [i, x, y, top] of [[0, 17, 4.5, 8200], [1, 21, 4.5, 7600], [2, 17, 7.8, 7900], [3, 21, 7.8, 6900]])
    rect(`timber-post-${i}`, x!, y!, .42, .42, top!, 4400, false);
  rect('timber-crossbar', 17, 4.5, 4.4, .4, 7750, 7350, false);
  rect('timber-boom', 18.8, 5, .42, 8, 7150, 6800, false);
  for (const [i, x, y, w, h, top] of [[0, 11, 9.4, 1.5, 1.1, 650], [1, 12.8, 9.4, 1, 1, 900], [2, 19, 13, 1, 1.2, 750]])
    rect(`cut-block-${i}`, x!, y!, w!, h!, top!);
  // Fallen angular boulders sit outside the clear entry and climbing lanes.
  for (const [n, cx, cy, radius, height] of [[0, 9, 23, 1.3, 850], [1, 23, 23, 1.4, 1100], [2, 24, 2, .8, 650]]) {
    const ring = Array.from({ length: 6 }, (_, i) => quarryPoint(plan, cx! + Math.cos(i * Math.PI / 3) * radius!, cy! + Math.sin(i * Math.PI / 3) * radius!));
    const center = quarryPoint(plan, cx!, cy!);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!, det = (b.x - a.x) * (center.y - a.y) - (center.x - a.x) * (b.y - a.y);
      const sx = -height! * (b.y - a.y) / det, sy = height! * (b.x - a.x) / det;
      const x = Math.min(a.x, b.x, center.x), y = Math.min(a.y, b.y, center.y);
      parts.push({ id: `${CINDER_QUARRY_PREFIX}boulder-${n}-${i}`, x, y, w: Math.max(a.x, b.x, center.x) - x, h: Math.max(a.y, b.y, center.y) - y,
        top: height!, bottom: 0, outline: [a, b, center], surfacePlane: [sx, sy, -sx * a.x - sy * a.y], recoverToTop: true });
    }
  }
  return parts;
}
