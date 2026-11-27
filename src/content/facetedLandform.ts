import type { TemplePlatform } from './templeElevation';

export interface ClimbPoint { readonly x: number; readonly y: number; readonly height: number }
export function sampleClimb(points: readonly ClimbPoint[], x: number, y: number): { distance: number; height: number } {
  let distance = Infinity, height = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
    if (d < distance) { distance = d; height = a.height + (b.height - a.height) * t; }
  }
  return { distance, height };
}

interface FacetedLandform {
  kind: string;
  w: number; h: number; columns: number; rows: number;
  heightAt: (x: number, y: number) => number;
  climb: readonly ClimbPoint[];
  trailWidth: number;
  discardFlatBase?: boolean;
  anchors?: readonly { column: number; row: number; x: number; y: number }[];
}

/** Shared affine facets keep drawn slopes, footing, plot clipping and the map
 * on one surface. Profiles own their silhouette and climb, not this mesher. */
export function facetedLandform(profile: FacetedLandform, originX: number, originY: number): TemplePlatform[] {
  const platforms: TemplePlatform[] = [], nx = profile.columns, ny = profile.rows;
  const points = Array.from({ length: ny + 1 }, (_, row) => Array.from({ length: nx + 1 }, (_, col) => {
    const edge = !row || !col || row === ny || col === nx;
    let x = col * profile.w / nx + (edge ? 0 : Math.sin(col * 4.17 + row * 2.13) * .22);
    let y = row * profile.h / ny + (edge ? 0 : Math.cos(col * 2.71 - row * 3.41) * .2);
    const anchor = profile.anchors?.find(a => a.column === col && a.row === row);
    if (anchor) { x = anchor.x; y = anchor.y; }
    return { x: x + originX, y: y + originY, height: profile.heightAt(x, y) };
  }));
  const add = (a: typeof points[number][number], b: typeof a, c: typeof a) => {
    if (profile.discardFlatBase && Math.max(a.height, b.height, c.height) === 0) return;
    const determinant = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    const slopeX = ((b.height - a.height) * (c.y - a.y) - (c.height - a.height) * (b.y - a.y)) / determinant;
    const slopeY = ((b.x - a.x) * (c.height - a.height) - (c.x - a.x) * (b.height - a.height)) / determinant;
    const x = Math.min(a.x, b.x, c.x), y = Math.min(a.y, b.y, c.y);
    platforms.push({ id: `highland-${profile.kind}-facet-${platforms.length}`, x, y,
      w: Math.max(a.x, b.x, c.x) - x, h: Math.max(a.y, b.y, c.y) - y,
      bottom: 0, top: Math.max(a.height, b.height, c.height), recoverToTop: true,
      outline: [a, b, c].map(v => ({ x: v.x, y: v.y })),
      surfacePlane: [slopeX, slopeY, a.height - slopeX * a.x - slopeY * a.y],
      surfaceTrail: sampleClimb(profile.climb, (a.x + b.x + c.x) / 3 - originX, (a.y + b.y + c.y) / 3 - originY).distance < profile.trailWidth,
    });
  };
  for (let row = 0; row < ny; row++) for (let col = 0; col < nx; col++) {
    const a = points[row]![col]!, b = points[row]![col + 1]!, c = points[row + 1]![col]!, d = points[row + 1]![col + 1]!;
    if ((row + col) % 2) { add(a, b, c); add(b, d, c); }
    else { add(a, b, d); add(a, d, c); }
  }
  return platforms;
}
