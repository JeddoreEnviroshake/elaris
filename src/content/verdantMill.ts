import type { TemplePlatform } from './templeElevation';

export interface MillPlot { readonly x: number; readonly z: number; readonly facing: 1 | -1 }
export interface MillSite { readonly tileX: number; readonly tileY: number }

// Saves and the multiplayer state hash require integers. Only geometry uses
// the half-tile centre. Keep its identity stable for the movement index.
const plots = new WeakMap<MillSite, MillPlot>();
export function millPlot(site: MillSite): MillPlot {
  let plot = plots.get(site);
  if (!plot) {
    plot = { x: site.tileX + .5, z: site.tileY + .5, facing: site.tileY < 85 ? 1 : -1 };
    plots.set(site, plot);
  }
  return plot;
}

export function validMillSite(value: unknown): value is MillSite {
  if (!value || typeof value !== 'object') return false;
  const { tileX, tileY } = value as MillSite;
  return Number.isInteger(tileX) && Number.isInteger(tileY) && tileX >= 22 && tileX <= 39
    && ((tileY >= 70 && tileY <= 76) || (tileY >= 94 && tileY <= 100));
}

export const millYaw = (p: MillPlot) => p.facing === 1 ? -Math.PI / 18 : Math.PI + Math.PI / 18;
export const millReserved = (p: MillSite, tileX: number, tileY: number) =>
  Math.abs(tileX - p.tileX) <= 6 && Math.abs(tileY - p.tileY) <= 5;

// Keep the broad stone foot solid through a jump. The gallery overhangs it.
export const MILL_RADIUS = 2.48;
const combined = new WeakMap<MillPlot, readonly TemplePlatform[]>();
export function withMillTower(ground: readonly TemplePlatform[], site: MillSite): readonly TemplePlatform[] {
  const p = millPlot(site);
  const cached = combined.get(p);
  if (cached) return cached;
  const r = MILL_RADIUS;
  const outline = Array.from({ length: 24 }, (_, i) => {
    const a = i * Math.PI / 12;
    return { x: p.x + r * Math.cos(a), y: p.z + r * Math.sin(a) };
  });
  const result = [...ground, { id: 'verdant-windmill', x: p.x - r, y: p.z - r, w: 2*r, h: 2*r,
    bottom: 0, top: 10960, outline }];
  combined.set(p, result);
  return result;
}
