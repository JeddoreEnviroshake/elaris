import type { TileRect } from './templeParts';

/** Authored solids, shared by collision and art. Heights are integer milliblocks. */
export interface TemplePlatform extends TileRect {
  readonly id: string;
  readonly bottom: number;
  readonly top: number;
  readonly stair?: boolean;
  /** Optional absolute tile contour. Rectangular temple floors omit it. */
  readonly outline?: readonly { readonly x: number; readonly y: number }[];
  /** Old flat-floor saves here must resume on top rather than inside an enclosed undercroft. */
  readonly recoverToTop?: boolean;
  /** Optional affine height in milliblocks: ax + by + c, in world tiles. */
  readonly surfacePlane?: readonly [number, number, number];
  readonly surfaceTrail?: boolean;
}

export function platformTopAt(p: TemplePlatform, x: number, y: number): number {
  if (!p.surfacePlane) return p.top;
  const [a, b, c] = p.surfacePlane;
  return Math.max(p.bottom, Math.min(p.top, Math.round(a * x + b * y + c)));
}

/** Shared top footprint for rendering, footing, side collision and old-save recovery. */
export function platformContains(p: TemplePlatform, x: number, y: number): boolean {
  if (x < p.x || x >= p.x + p.w || y < p.y || y >= p.y + p.h) return false;
  if (!p.outline) return true;
  let inside = false;
  for (let i = 0, j = p.outline.length - 1; i < p.outline.length; j = i++) {
    const a = p.outline[i]!, b = p.outline[j]!;
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function stairs(id: string, x: number, y: number, direction: 'east' | 'west' | 'north'): TemplePlatform[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `${id}-${i}`, stair: true, bottom: 0, top: (i + 1) * 275,
    x: x + (direction === 'east' ? i * .5 : direction === 'west' ? 3.5 - i * .5 : 0),
    y: y + (direction === 'north' ? 3.5 - i * .5 : 0),
    w: direction === 'north' ? 3 : .5, h: direction === 'north' ? .5 : 3,
  }));
}

export const EARTH_PLATFORMS: readonly TemplePlatform[] = [
  ...stairs('gallery-east-stair', 66, 90, 'west'),
  { id: 'gallery-east-deck', x: 63, y: 90, w: 3, h: 3, bottom: 1950, top: 2200, recoverToTop: true },
  { id: 'gallery-west-deck', x: 60, y: 90, w: 2, h: 3, bottom: 1950, top: 2200, recoverToTop: true },
  ...stairs('gallery-west-stair', 56, 90, 'east'),
  ...stairs('hub-stair', 85, 90, 'north'),
  { id: 'hub-overlook', x: 84, y: 87, w: 5, h: 3, bottom: 1950, top: 2200 },
];

/** Only these small breaks admit ordinary jumps. The puzzle chasm stays gated. */
export interface TempleJumpGap extends TileRect { readonly recoverBelow: number }
export const EARTH_JUMP_GAPS: readonly TempleJumpGap[] = [{ x: 62, y: 90, w: 1, h: 3, recoverBelow: 1400 }];
