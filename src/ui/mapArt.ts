import { WORLD_TILES } from '../config/platform';
import type { TerrainKind } from '../simulation/landscape';
import type { AreaThemeId, Facing } from '../simulation/state';

const LAND: Record<AreaThemeId, string> = {
  elaris: '#bdc293', forest: '#8fa880', mountain: '#b4ad98',
  meadow: '#c4c694', thicket: '#9ba783', marsh: '#a5b4a0',
};
const LOCAL_LAND: Record<AreaThemeId, string> = {
  elaris: '#7a9067', forest: '#58785e', mountain: '#858875',
  meadow: '#9da773', thicket: '#687c57', marsh: '#788e80',
};

/** A sampled relief drawing. Neighbours reuse the same queries as the base layer. */
export function drawMapRelief(
  ctx: CanvasRenderingContext2D, size: number, step: number, theme: AreaThemeId,
  query: (x: number, y: number) => TerrainKind, atlas = false,
): void {
  const count = Math.ceil(WORLD_TILES / step);
  const samples = Array.from({ length: count }, (_, y) =>
    Array.from({ length: count }, (_, x) => query(x * step, y * step)));
  const unit = size / count;
  ctx.fillStyle = atlas ? '#c3c29d' : LOCAL_LAND[theme];
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
    const kind = samples[y]![x]!;
    const px = x * unit; const py = y * unit;
    const wash = Math.sin(Math.PI * x / count) * Math.sin(Math.PI * y / count);
    if (atlas && kind === 'ground') {
      ctx.fillStyle = LAND[theme]; ctx.globalAlpha = wash * .5;
      ctx.fillRect(px, py, unit + .2, unit + .2); ctx.globalAlpha = 1;
    }
    ctx.fillStyle = kind === 'deep-water' ? '#487b86'
      : kind === 'shallow-water' ? '#79a6a2' : kind === 'bridge' ? '#b69763'
        : kind === 'rock-wall' ? '#7b8073'
          : `rgba(45,65,33,${.012 + (Math.sin(x * .6) * Math.cos(y * .45) + 1) * .012})`;
    ctx.fillRect(px, py, unit + .2, unit + .2);
    if (kind === 'rock-wall' || kind === 'shallow-water' || kind === 'deep-water') {
      const edge = kind === 'rock-wall' ? '#d5d2b1' : '#c5d0b0';
      if (y > 0 && samples[y - 1]![x] !== kind) {
        ctx.fillStyle = edge; ctx.fillRect(px, py, unit + .2, atlas ? .8 : .6);
      }
      if (x + 1 < count && samples[y]![x + 1] !== kind) {
        ctx.fillStyle = 'rgba(28,48,46,.35)'; ctx.fillRect(px + unit - .7, py, .7, unit);
      }
      if (kind === 'deep-water' && (x * 3 + y) % 11 === 0) {
        ctx.fillStyle = 'rgba(220,237,213,.3)'; ctx.fillRect(px, py + unit / 2, unit * .7, .5);
      }
    } else if (atlas && kind === 'ground' && (x * 7 + y * 11) % 47 === 0) {
      // Ink grass strokes give the wash texture without inventing obstacles.
      ctx.strokeStyle = 'rgba(50,70,40,.18)'; ctx.lineWidth = .6;
      ctx.beginPath(); ctx.moveTo(px, py + 2); ctx.lineTo(px + 1, py);
      ctx.moveTo(px + 2, py + 2); ctx.lineTo(px + 3, py + .5); ctx.stroke();
    }
  }
  if (atlas) {
    // Conventional cartographic vegetation and relief within each biome wash.
    // These are small ink motifs; the coloured water and cliffs remain authoritative.
    for (let y = 5; y < count - 4; y += 7) for (let x = 4; x < count - 4; x += 7) {
      const sx = x + (y % 3); const sy = y + (x % 3);
      if (samples[sy]?.[sx] !== 'ground' || samples[sy - 1]?.[sx] !== 'ground') continue;
      const px = sx * unit; const py = sy * unit;
      ctx.lineWidth = .7; ctx.strokeStyle = 'rgba(58,72,47,.35)';
      if (theme === 'forest' || theme === 'thicket') {
        for (const dx of [-3, 2]) {
          ctx.fillStyle = 'rgba(80,112,71,.25)'; ctx.beginPath();
          ctx.moveTo(px + dx, py - 7); ctx.lineTo(px + dx + 4, py + 1);
          ctx.lineTo(px + dx - 4, py + 1); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(px + dx, py + 1); ctx.lineTo(px + dx, py + 4); ctx.stroke();
        }
      } else if (theme === 'mountain') {
        ctx.strokeStyle = 'rgba(86,77,58,.35)'; ctx.beginPath();
        ctx.moveTo(px - 5, py + 2); ctx.lineTo(px, py - 7); ctx.lineTo(px + 6, py + 2);
        ctx.moveTo(px, py - 7); ctx.lineTo(px + 1, py + 1);
        ctx.moveTo(px + 1, py - 3); ctx.lineTo(px + 4, py + 1); ctx.stroke();
      } else if (theme === 'marsh') {
        ctx.beginPath(); ctx.moveTo(px - 4, py + 3); ctx.lineTo(px + 5, py + 3);
        ctx.moveTo(px, py + 2); ctx.lineTo(px, py - 4);
        ctx.moveTo(px, py); ctx.lineTo(px - 3, py - 2); ctx.stroke();
      }
    }
  }
}

export function drawPlayerArrow(ctx: CanvasRenderingContext2D, x: number, y: number, facing: Facing, size: number): void {
  const direction = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[facing];
  ctx.strokeStyle = '#26372c'; ctx.lineWidth = 2;
  ctx.fillStyle = '#fff5cc'; ctx.beginPath();
  for (const [angle, radius] of [[0, size], [2.35, size * .8], [Math.PI, size * .3], [-2.35, size * .8]]) {
    const px = x + Math.cos(direction + angle!) * radius!;
    const py = y + Math.sin(direction + angle!) * radius!;
    if (angle === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

/** Small ink vignettes, drawn in map coordinates so labels and pins stay aligned. */
export function drawAtlasSettlement(ctx: CanvasRenderingContext2D, x: number, y: number, identity: string, restored: readonly boolean[] = [true, true, true, true, true, true]): void {
  ctx.fillStyle = 'rgba(69,51,26,.16)'; ctx.beginPath(); ctx.arc(x, y + 5, 24, 0, Math.PI * 2); ctx.fill();
  const roof = identity === 'Sylvaren' ? '#567f72' : identity === 'Cinderpost' ? '#985b3e' : '#867458';
  for (let i = 0; i < 6; i++) {
    const bx = x + (i % 3 - 1) * 13; const by = y + Math.floor(i / 3) * 10 - 6;
    const standing = restored[i];
    ctx.lineWidth = 1; ctx.strokeStyle = '#51462f'; ctx.fillStyle = standing ? '#e2c995' : '#a69b7e';
    ctx.fillRect(bx - 5, by - (standing ? 7 : 2), 10, standing ? 10 : 5);
    ctx.strokeRect(bx - 5, by - (standing ? 7 : 2), 10, standing ? 10 : 5);
    ctx.fillStyle = standing ? roof : '#7d7562'; ctx.beginPath();
    ctx.moveTo(bx - 7, by - (standing ? 7 : 2)); ctx.lineTo(bx - 1, by - (standing ? 14 : 5));
    ctx.lineTo(bx + 6, by - (standing ? 7 : 1)); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (standing) { ctx.fillStyle = '#715c3c'; ctx.fillRect(bx - 1, by - 2, 3, 5); }
    if (i === 0 && standing && (identity === 'Elaris' || identity === 'Cinderpost')) {
      ctx.fillStyle = '#66553f'; ctx.fillRect(bx + 3, by - 17, 3, 8);
      ctx.strokeStyle = 'rgba(83,76,56,.4)'; ctx.beginPath(); ctx.moveTo(bx + 4, by - 19);
      ctx.lineTo(bx + 1, by - 23); ctx.lineTo(bx + 5, by - 27); ctx.stroke();
    }
  }
  if (identity === 'Sylvaren') {
    for (const dx of [-23, 23]) {
      ctx.fillStyle = '#695e40'; ctx.fillRect(x + dx - 1, y - 13, 3, 23);
      ctx.fillStyle = '#597c61'; ctx.strokeStyle = '#405c46'; ctx.beginPath();
      ctx.arc(x + dx, y - 17, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  if (identity === 'Ironwatch') {
    ctx.fillStyle = '#c0baa0'; ctx.strokeStyle = '#51462f'; ctx.fillRect(x - 5, y - 29, 10, 22);
    ctx.strokeRect(x - 5, y - 29, 10, 22);
    for (let i = 0; i < 3; i++) ctx.fillRect(x - 6 + i * 5, y - 33, 3, 5);
  }
  if (identity === 'Stillwater') {
    ctx.fillStyle = '#d9c59d'; ctx.strokeStyle = '#51462f';
    ctx.fillRect(x - 4, y - 25, 8, 22); ctx.strokeRect(x - 4, y - 25, 8, 22);
    ctx.fillStyle = '#65796d'; ctx.beginPath(); ctx.moveTo(x - 6, y - 25);
    ctx.lineTo(x, y - 37); ctx.lineTo(x + 6, y - 25); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (identity === 'Kestrel Crossing') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#dfc897' : '#a86e4d'; ctx.fillRect(x - 15 + i * 6, y - 3, 6, 6);
    }
    ctx.strokeStyle = '#655033'; ctx.strokeRect(x - 15, y - 3, 30, 6);
  } else if (identity === 'Hollowmarch') {
    ctx.fillStyle = '#c0b38d'; ctx.strokeStyle = '#6c664e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y - 3, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y - 3, 9, 0, Math.PI * 2); ctx.stroke();
  } else if (identity === 'Verdant Reach') {
    ctx.strokeStyle = '#8a7542'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const wx = x - 23 + i * 2;
      ctx.beginPath(); ctx.moveTo(wx, y + 9); ctx.lineTo(wx, y - 2);
      ctx.moveTo(wx - 2, y); ctx.lineTo(wx, y + 2); ctx.lineTo(wx + 2, y); ctx.stroke();
    }
  } else if (identity === 'Fallowmere') {
    ctx.strokeStyle = '#59482f'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 23, y + 8); ctx.lineTo(x + 23, y - 10);
    ctx.lineTo(x + 15, y - 10); ctx.stroke();
    ctx.fillStyle = '#ae7949'; ctx.fillRect(x + 14, y - 8, 7, 7); ctx.strokeRect(x + 14, y - 8, 7, 7);
  }
}
