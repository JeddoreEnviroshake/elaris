import type { TemplePlatform } from './templeElevation';
import { facetedLandform } from './facetedLandform';

/** Local tiles and milliblocks. Shared by the mountain, trail and walkthroughs.
 * Wide bends allow ordinary walking; no jump or temple ability is required. */
export const SPLITBACK_CLIMB = [
  { x: 35, y: 25, height: 0 },
  { x: 31, y: 23, height: 550 },
  { x: 8, y: 20, height: 2200 },
  { x: 10, y: 18, height: 2750 },
  { x: 33, y: 14, height: 4400 },
  { x: 30, y: 12, height: 4950 },
  { x: 21, y: 9, height: 6600 },
] as const;

export function splitbackTrailAt(x: number, y: number): { distance: number; height: number } {
  let distance = Infinity, height = 0;
  for (let i = 1; i < SPLITBACK_CLIMB.length; i++) {
    const a = SPLITBACK_CLIMB[i - 1]!, b = SPLITBACK_CLIMB[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
    if (d < distance) { distance = d; height = a.height + (b.height - a.height) * t; }
  }
  return { distance, height };
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
function ridgeHeight(x: number, y: number): number {
  const ends = Math.min(clamp(x / 5), clamp((42 - x) / 6));
  const crest = 6 + Math.sin(x * .29) * 1.1;
  // A steep fractured north face and a much longer south shoulder. Uneven
  // gullies break the front into buttresses instead of concentric shelves.
  const shoulder = y < crest ? clamp(y / crest) : clamp((25 - y) / (25 - crest));
  const ribs = Math.sin(x * .63 + y * .24) * 390 + Math.sin(x * 1.13 - y * .51) * 180;
  let height = ends * shoulder * (6000 + ribs);
  const peak = (cx: number, cy: number, rx: number, ry: number, top: number) =>
    top * Math.max(0, 1 - Math.hypot((x - cx) / rx, (y - cy) / ry));
  height = Math.max(height, peak(11, 6, 9, 5.5, 9900), peak(31, 6.5, 8, 5.5, 8800));
  const trail = splitbackTrailAt(x, y);
  const blend = clamp((trail.distance - 1.5) / 1.7);
  height = trail.height * (1 - blend) + height * blend;
  // The last turn opens onto a small resting shelf between the two peaks.
  if (Math.hypot(x - 21, y - 9) < 2) height = 6600;
  if (x === 0 || x === 42 || y === 0 || y === 25) height = 0;
  return Math.max(0, Math.round(height));
}

/** Facets carry an affine top plane. Their cap vertices and movement queries
 * evaluate that same plane, including after scaling and property clipping. */
export function splitbackPlatforms(originX: number, originY: number): TemplePlatform[] {
  return facetedLandform({ kind: 'slate-ridge', w: 42, h: 25, columns: 28, rows: 17,
    heightAt: ridgeHeight, climb: SPLITBACK_CLIMB, trailWidth: 1.6, anchors: [
      { column: 7, row: 4, x: 11, y: 6 }, { column: 21, row: 4, x: 31, y: 6.5 },
      { column: 14, row: 6, x: 21, y: 9 },
    ] }, originX, originY);
}
