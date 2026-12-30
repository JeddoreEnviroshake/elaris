import type { AreaDescriptor } from '../simulation/state';
import { HIGHLAND_FORMATIONS, HIGHLAND_TRIAL_AREA, highlandPlatforms, type HighlandFormationKind } from './highlandFormations';
import { SPLITBACK_CLIMB } from './splitbackRidge';
import { PALE_TABLE_CLIMB } from './paleTable';
import { EMBER_TEETH_CLIMB } from './emberTeeth';
import { sampleClimb, type ClimbPoint } from './facetedLandform';
import { geographyHash, geographyWaterDistance, isWildernessArea } from './worldGeography';
import { isRoadPosition } from './roads';
import { townPrecinctForArea } from './townBuildings';
import { isRegionalLandmarkTileClear } from './regions';
import { platformTopAt, type TemplePlatform } from './templeElevation';

type HighlandArea = Pick<AreaDescriptor, 'x' | 'y' | 'theme'>;
export type HighlandGeology = 'mixed' | 'slate' | 'chalk' | 'ironstone' | 'basalt';
export interface HighlandVariant {
  readonly turn: number;
  readonly mirror: boolean;
  readonly stretchX: number;
  readonly stretchY: number;
  readonly heightScale: number;
  readonly bendX: number;
  readonly bendY: number;
  readonly erosion: number;
  readonly phase: number;
}
export interface RegionalHighlandPlot {
  readonly id: string;
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  readonly formation: HighlandFormationKind;
  readonly variant: HighlandVariant;
}
export interface RegionalHighlandPlan {
  readonly family: 'ridge-country' | 'tablelands' | 'iron-crowns' | 'mixed-pass';
  readonly geology: HighlandGeology;
  readonly plots: readonly RegionalHighlandPlot[];
}
const plans = new Map<string, RegionalHighlandPlan>();
const kinds: readonly HighlandFormationKind[][] = [
  ['slate-ridge', 'slate-ridge'], ['limestone-mesa', 'limestone-mesa'],
  ['rust-crags', 'rust-crags'], ['slate-ridge', 'limestone-mesa', 'rust-crags'],
];
const families = ['ridge-country', 'tablelands', 'iron-crowns', 'mixed-pass'] as const;
const geology: readonly HighlandGeology[] = ['slate', 'chalk', 'ironstone', 'basalt'];
const baseClimbs = { 'slate-ridge': SPLITBACK_CLIMB, 'limestone-mesa': PALE_TABLE_CLIMB, 'rust-crags': EMBER_TEETH_CLIMB };

export function hasRegionalHighlands(area: HighlandArea): boolean {
  return area.theme === 'mountain' && isWildernessArea(area) && `${area.x},${area.y}` !== HIGHLAND_TRIAL_AREA;
}
function footprint(kind: HighlandFormationKind, v: HighlandVariant): { w: number; h: number } {
  const p = HIGHLAND_FORMATIONS.find(p => p.kind === kind)!;
  const w = p.w * v.stretchX, h = p.h * v.stretchY;
  return v.turn % 2 ? { w: h, h: w } : { w, h };
}
/** Adjacent generated highlands use different compositions. Cinderpost gets
 * darker volcanic-looking stone, without adding lava or changing its services. */
export function regionalHighlandPlan(seed: number, area: HighlandArea): RegionalHighlandPlan {
  const steps = regionalHighlandPlanSteps(seed, area);
  for (;;) { const next = steps.next(); if (next.done) return next.value; }
}

/**
 * Lay out an area's highland plan over several steps, so build-ahead can warm
 * the cache before anything needs it. A first plan is ~35 ms at phone speed,
 * almost all of it the tile mask; once cached, `regionalHighlandPlan` is free.
 */
export function* prepareRegionalHighlandPlanSteps(seed: number, area: HighlandArea): Generator<void, void> {
  yield* regionalHighlandPlanSteps(seed, area);
}

function* regionalHighlandPlanSteps(seed: number, area: HighlandArea): Generator<void, RegionalHighlandPlan> {
  const key = `${seed}:${area.x},${area.y}`, old = plans.get(key); if (old) return old;
  const cinderpost = area.x === -3 && area.y === 0;
  const offset = Math.floor(geographyHash(seed ^ 0x7f3101, 0, 0) * 4);
  const index = cinderpost ? 2 : ((area.x + area.y * 2 + offset) % 4 + 4) % 4;
  const family = families[index]!, rock = cinderpost ? 'basalt' : geology[index]!;
  const result: RegionalHighlandPlan = { family, geology: rock, plots: [] };
  if (!hasRegionalHighlands(area)) return result;
  const random = (salt: number) => geographyHash(seed ^ salt, area.x, area.y);
  const requested = kinds[index]!.map((kind, i) => {
    const r = (salt: number) => random(salt + i * 0x1701);
    return { kind, variant: {
      turn: Math.floor(r(0x731101) * 4), mirror: r(0x731102) > .5,
      stretchX: .88 + r(0x731103) * .4, stretchY: .8 + r(0x731104) * .4,
      heightScale: .78 + r(0x731105) * .42,
      bendX: (r(0x731106) - .5) * 2.4, bendY: (r(0x731107) - .5) * 2.4,
      erosion: .04 + r(0x731108) * .1, phase: r(0x731109) * Math.PI * 2,
    } satisfies HighlandVariant };
  });
  const precinct = townPrecinctForArea(`${area.x},${area.y}`), stride = 161;
  const mask = new Int32Array(stride * stride);
  for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) {
    if (x === 0 && y > 0 && y % 8 === 0) yield;
    const blocked = isRoadPosition(`${area.x},${area.y}`, x, y, 3)
      || isRegionalLandmarkTileClear(`${area.x},${area.y}`, x, y, 5)
      || (precinct.tilesWide > 0 && x >= precinct.tileX - 4 && x <= precinct.tileX + precinct.tilesWide + 4
        && y >= precinct.tileY - 4 && y <= precinct.tileY + precinct.tilesHigh + 4)
      || geographyWaterDistance(seed, area.x * 160 + x, area.y * 160 + y) < 3;
    const at = (y + 1) * stride + x + 1;
    mask[at] = Number(blocked) + mask[at - 1]! + mask[at - stride]! - mask[at - stride - 1]!;
  }
  const clear = (x: number, y: number, w: number, h: number) => {
    const l = Math.floor(x - 2), r = Math.ceil(x + w + 2), t = Math.floor(y - 2), b = Math.ceil(y + h + 2);
    return mask[b * stride + r]! - mask[t * stride + r]! - mask[b * stride + l]! + mask[t * stride + l]! === 0;
  };
  const candidates: Array<{ x: number; y: number; rank: number }> = [];
  for (let y = 7; y <= 140; y += 5) for (let x = 7; x <= 140; x += 5)
    candidates.push({ x, y, rank: geographyHash(seed ^ 0x731201, area.x * 160 + x, area.y * 160 + y) });
  candidates.sort((a, b) => a.rank - b.rank);
  let selected: RegionalHighlandPlot[] = [];
  // Fit the intended composition first; very wet seeds get fewer/smaller
  // formations rather than losing a river or cutting a road/service entrance.
  yield;
  for (let count = requested.length; count > 0 && !selected.length; count--) {
    for (const scale of [1, .85, .7, .55]) {
      const choices = requested.slice(0, count).map((request, i) => {
        const variant = { ...request.variant, stretchX: request.variant.stretchX * scale, stretchY: request.variant.stretchY * scale };
        const size = footprint(request.kind, variant);
        return candidates.filter(c => c.x + size.w <= 153 && c.y + size.h <= 153 && clear(c.x, c.y, size.w, size.h))
          .map(c => ({ id: `regional-${family}-${i}`, x: c.x, y: c.y, ...size, formation: request.kind, variant }));
      });
      const chosen: RegionalHighlandPlot[] = []; let attempts = 0;
      const place = (i: number): boolean => {
        if (i === choices.length) return true;
        for (const c of choices[i]!) {
          if (++attempts > 10000) return false;
          if (chosen.some(b => c.x < b.x + b.w + 6 && c.x + c.w + 6 > b.x && c.y < b.y + b.h + 6 && c.y + c.h + 6 > b.y)) continue;
          chosen.push(c); if (place(i + 1)) return true; chosen.pop();
        }
        return false;
      };
      if (place(0)) { selected = chosen; break; }
      yield;
    }
  }
  // Another caller may have finished the same plan while this one was paused.
  const done = plans.get(key); if (done) return done;
  const plan = { ...result, plots: selected };
  if (plans.size >= 128) plans.delete(plans.keys().next().value!);
  plans.set(key, plan); return plan;
}

function transform(plot: RegionalHighlandPlot, x: number, y: number): { x: number; y: number } {
  const p = HIGHLAND_FORMATIONS.find(p => p.kind === plot.formation)!, v = plot.variant;
  const bend = Math.sin(Math.PI * x / p.w) * Math.sin(Math.PI * y / p.h);
  let u = x + v.bendX * bend * Math.sin(y * Math.PI * 2 / p.h);
  const z = (y + v.bendY * bend * Math.sin(x * Math.PI * 2 / p.w)) * v.stretchY;
  if (v.mirror) u = p.w - u;
  u *= v.stretchX;
  const w = p.w * v.stretchX, h = p.h * v.stretchY;
  const at = v.turn === 0 ? { x: u, y: z } : v.turn === 1 ? { x: h - z, y: u }
    : v.turn === 2 ? { x: w - u, y: h - z } : { x: z, y: w - u };
  return { x: plot.x + at.x, y: plot.y + at.y };
}
export function regionalHighlandClimb(plot: RegionalHighlandPlot): readonly ClimbPoint[] {
  const points = baseClimbs[plot.formation], result: ClimbPoint[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2.5);
    for (let step = i === 1 ? 0 : 1; step <= steps; step++) {
      const t = step / steps;
      result.push({ ...transform(plot, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t),
        height: Math.round((a.height + (b.height - a.height) * t) * plot.variant.heightScale) });
    }
  }
  return result;
}
export function regionalHighlandPlatforms(plot: RegionalHighlandPlot): readonly TemplePlatform[] {
  const profile = HIGHLAND_FORMATIONS.find(p => p.kind === plot.formation)!;
  return highlandPlatforms(profile, 0, 0).map(p => {
    const vertices = p.outline!.map(v => {
      const trail = sampleClimb(baseClimbs[plot.formation], v.x, v.y);
      const exposed = Math.max(0, Math.min(1, (trail.distance - 3) / 3));
      const weather = 1 + plot.variant.erosion * exposed * Math.sin(v.x * .53 + plot.variant.phase) * Math.cos(v.y * .4 - plot.variant.phase);
      return { ...transform(plot, v.x, v.y), height: Math.round(platformTopAt(p, v.x, v.y) * plot.variant.heightScale * weather) };
    });
    const [a, b, c] = vertices as [typeof vertices[number], typeof vertices[number], typeof vertices[number]];
    const det = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    const sx = ((b.height - a.height) * (c.y - a.y) - (c.height - a.height) * (b.y - a.y)) / det;
    const sy = ((b.x - a.x) * (c.height - a.height) - (c.x - a.x) * (b.height - a.height)) / det;
    const x = Math.min(...vertices.map(v => v.x)), y = Math.min(...vertices.map(v => v.y));
    return { ...p, id: p.id.replace(`highland-${plot.formation}-`, `highland-${plot.formation}-${plot.id}-`), x, y,
      w: Math.max(...vertices.map(v => v.x)) - x, h: Math.max(...vertices.map(v => v.y)) - y,
      top: Math.max(...vertices.map(v => v.height)), surfacePlane: [sx, sy, a.height - sx * a.x - sy * a.y] as const,
      outline: vertices.map(v => ({ x: v.x, y: v.y })) };
  });
}
