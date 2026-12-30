import { facetedLandform, sampleClimb } from './facetedLandform';
import type { TemplePlatform } from './templeElevation';

/** Short alternating rock-cut bends through a fractured south-facing notch. */
export const EMBER_TEETH_CLIMB = [
  { x: 15, y: 32, height: 0 }, { x: 18, y: 28, height: 1100 },
  { x: 11, y: 24, height: 2750 }, { x: 13, y: 21, height: 3850 },
  { x: 19, y: 18, height: 5500 }, { x: 15, y: 16, height: 6600 },
  { x: 18, y: 13, height: 7700 }, { x: 15, y: 11, height: 8800 },
] as const;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
function heightAt(x: number, y: number): number {
  const peak = (cx: number, cy: number, rx: number, ry: number, top: number) =>
    Math.max(0, 1 - Math.hypot((x - cx) / rx, (y - cy) / ry)) * top;
  const apron = clamp(1 - Math.hypot((x - 14.5) / 15, (y - 17) / 18));
  const fractured = 1 + .055 * Math.sin(x * 1.2 + y * .8) - .04 * Math.cos(x * .7 - y);
  let height = Math.max(apron * 3000, peak(21, 7, 7, 9, 11000),
    peak(7, 9, 5.5, 8, 8500), peak(24, 19, 4.5, 7, 6600)) * fractured;
  const trail = sampleClimb(EMBER_TEETH_CLIMB, x, y), blend = clamp((trail.distance - 1.6) / 1.1);
  height = trail.height * (1 - blend) + height * blend;
  if (Math.hypot(x - 15, y - 11) < 1.7) height = 8800;
  if (x === 21 && y === 7) height = 11000;
  if (x === 7 && y === 9) height = 8500;
  if (x === 24 && y === 19) height = 6600;
  if (x === 0 || x === 29 || y === 0 || y === 32) height = 0;
  return Math.max(0, Math.round(height));
}
export function emberTeethPlatforms(x: number, y: number): TemplePlatform[] {
  return facetedLandform({ kind: 'rust-crags', w: 29, h: 32, columns: 24, rows: 27,
    heightAt, climb: EMBER_TEETH_CLIMB, trailWidth: 1.45, discardFlatBase: true, anchors: [
      { column: 17, row: 6, x: 21, y: 7 }, { column: 6, row: 8, x: 7, y: 9 },
      { column: 20, row: 16, x: 24, y: 19 }, { column: 12, row: 9, x: 15, y: 11 },
    ] }, x, y);
}
