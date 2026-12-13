import { facetedLandform, sampleClimb } from './facetedLandform';
import type { TemplePlatform } from './templeElevation';

/** A broad western rim walk, rather than Splitback's crossing switchbacks. */
export const PALE_TABLE_CLIMB = [
  { x: 5, y: 34, height: 0 }, { x: 4, y: 29, height: 650 },
  { x: 4.5, y: 23, height: 1500 }, { x: 6, y: 17, height: 2400 },
  { x: 7, y: 11, height: 3300 }, { x: 11, y: 8, height: 4100 },
  { x: 15, y: 11, height: 4400 },
] as const;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
function heightAt(x: number, y: number): number {
  const u = (x - 15.5) / 13, v = (y - 14) / 13, angle = Math.atan2(v, u);
  const radius = (Math.abs(u) ** 4 + Math.abs(v) ** 4) ** .25
    + .035 * Math.sin(angle * 5) + .02 * Math.sin(angle * 11);
  const shoulder = clamp((1.24 - radius) / .46);
  let height = shoulder * 4400;
  // Scalloped weathering stays on the rim; the wide table remains quiet and flat.
  if (shoulder < 1) height += Math.sin(x * .72 + y * .31) * 190 * Math.sin(shoulder * Math.PI);
  const trail = sampleClimb(PALE_TABLE_CLIMB, x, y), blend = clamp((trail.distance - 2.2) / 1.8);
  height = trail.height * (1 - blend) + height * blend;
  if (Math.hypot(x - 15, y - 11) < 2.7) height = 4400;
  if (x === 0 || x === 31 || y === 0 || y === 34) height = 0;
  return Math.max(0, Math.min(4400, Math.round(height)));
}
export function paleTablePlatforms(x: number, y: number): TemplePlatform[] {
  return facetedLandform({ kind: 'limestone-mesa', w: 31, h: 34, columns: 21, rows: 23,
    heightAt, climb: PALE_TABLE_CLIMB, trailWidth: 2.2, discardFlatBase: true,
    anchors: [{ column: 10, row: 7, x: 15, y: 11 }] }, x, y);
}
