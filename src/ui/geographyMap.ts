import type { AreaDescriptor } from '../simulation/state';
import { wildernessPlatforms } from '../content/wildernessLandforms';

export function drawWildernessContours(ctx: CanvasRenderingContext2D, seed: number, area: AreaDescriptor, size: number): void {
  const platforms = wildernessPlatforms(seed, area).filter(p => p.outline);
  if (!platforms.length) return;
  ctx.save(); ctx.lineWidth = .65; ctx.strokeStyle = 'rgba(91,80,51,.65)'; ctx.fillStyle = 'rgba(123,123,78,.17)';
  for (const p of platforms) {
    ctx.beginPath(); p.outline!.forEach((v, i) => { const x = v.x / 160 * size, y = v.y / 160 * size; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
