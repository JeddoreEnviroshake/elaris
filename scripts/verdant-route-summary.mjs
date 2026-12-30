// node scripts/verdant-route-summary.mjs v2
// Reduce stored browser traces without rerunning the game. An adjacent pair
// here measures unchanged-run noise, not the effect of a different build.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

function quantile(values, q) {
  const sorted = [...values].sort((a, b) => a - b);
  assert(sorted.length && sorted.every(Number.isFinite));
  return sorted[Math.floor(q * sorted.length)];
}

const pass = process.argv[2] ?? 'current';
const fmt = value => value.toFixed(1);
const timings = a => [quantile(a, .5), quantile(a, .95)].map(fmt).join('/');
const range = values => Math.min(...values) + '–' + Math.max(...values);
const peak = values => Math.max(...values);
console.log('| View | Mode | Halls | Frame ms | CPU ms | Max paired CPU gap | >25 ms | Peak draws / triangles | Textures / geometries |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const view of ['desktop', 'phone-viewport']) {
  for (const mode of ['quality', 'performance']) for (const halls of ['bare', 'full']) {
    const path = `tmp/verdant-route/${pass}/${view}/${mode}-${halls}.json`;
    const { seed, quality, full, runs } = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(seed, 924273);
    assert.equal(quality, mode);
    assert.equal(full, halls === 'full');
    assert.equal(runs.length, 6);
    for (const r of runs) {
      assert.equal(r.intervals.length, 187);
      assert(r.cpu.length > 0 && r.cpu.length === r.draws.length && r.draws.length === r.triangles.length);
      assert(r.draws.every(n => n > 0) && r.triangles.every(n => n > 0));
    }
    const frames = runs.flatMap(r => r.intervals);
    const cpu = runs.flatMap(r => r.cpu);
    const gap = [.5, .95].map(q => fmt(peak([0, 2, 4].map(i =>
      Math.abs(quantile(runs[i].cpu, q) - quantile(runs[i+1].cpu, q)))))).join('/');
    const slow = fmt(100 * frames.filter(ms => ms > 25).length / frames.length) + '%';
    const geometry = peak(runs.flatMap(r => r.draws)) + ' / ' + peak(runs.flatMap(r => r.triangles));
    const assets = range(runs.map(r => r.textures)) + ' / ' + range(runs.map(r => r.geometries));
    console.log('| ' + [view, mode, halls, timings(frames), timings(cpu), gap, slow, geometry, assets].join(' | ') + ' |');
  }
}
