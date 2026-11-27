import type { AreaDescriptor } from '../simulation/state';
import { wildernessPlatforms } from '../content/wildernessLandforms';
import { platformTopAt } from '../content/templeElevation';

export function drawWildernessContours(ctx: CanvasRenderingContext2D, seed: number, area: AreaDescriptor, size: number): void {
  const platforms = wildernessPlatforms(seed, area).filter(p => p.outline);
  if (!platforms.length) return;
  ctx.save(); ctx.lineWidth = .65; ctx.strokeStyle = 'rgba(91,80,51,.65)'; ctx.fillStyle = 'rgba(123,123,78,.17)';
  for (const p of platforms) {
    ctx.beginPath(); p.outline!.forEach((v, i) => { const x = v.x / 160 * size, y = v.y / 160 * size; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath(); ctx.fill();
    if (!p.surfacePlane) ctx.stroke();
    else for (const height of [1100, 3300, 5500, 7700]) {
      const crossings: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < p.outline!.length; i++) {
        const a = p.outline![i]!, b = p.outline![(i + 1) % p.outline!.length]!;
        const ha = platformTopAt(p, a.x, a.y), hb = platformTopAt(p, b.x, b.y);
        if ((ha < height) === (hb < height)) continue;
        const t = (height - ha) / (hb - ha);
        crossings.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
      if (crossings.length === 2) {
        ctx.beginPath(); ctx.moveTo(crossings[0]!.x / 160 * size, crossings[0]!.y / 160 * size);
        ctx.lineTo(crossings[1]!.x / 160 * size, crossings[1]!.y / 160 * size); ctx.stroke();
      }
    }
  }
  ctx.restore();
}
