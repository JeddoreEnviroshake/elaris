// Compare alternating pairs of passes over the same route.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

function quantile(values, q = .5) {
  const a = [...values].sort((a, b) => a - b);
  assert(a.length && a.every(Number.isFinite));
  const i = Math.floor(q * a.length);
  return q === .5 && !(a.length % 2) ? (a[i - 1] + a[i]) / 2 : a[i];
}

const pass = process.argv[2] ?? 'v4-final';
const totals = [0,0], trials = [0,0,0], builds = [], controls = [];
let framesPerSide = 0;
console.log('| View | Mode | Halls | Frame off | Frame on | CPU off | CPU on | Paired CPU delta | >25 ms off/on | Peak draws off/on | Peak triangles off/on | Peak textures off/on | Peak geometries off/on |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const view of ['desktop', 'phone-viewport']) for (const mode of ['quality', 'performance']) for (const halls of ['bare', 'full']) {
  if (process.argv[3] && process.argv[3] !== view) continue;
  if (process.argv[4] && process.argv[4] !== mode + '-' + halls) continue;
  const path = `tmp/verdant-route/${pass}/${view}/${mode}-${halls}.json`;
  const { runs, combinedSetup } = JSON.parse(readFileSync(path, 'utf8'));
  assert(runs.length >= 6 && runs.length % 2 === 0);
  for (const [i, r] of runs.entries()) {
    assert.equal(r.shown, i % 4 === 1 || i % 4 === 2);
    assert.equal(r.intervals.length, 187);
  }
  const off = runs.filter(r => !r.shown), on = runs.filter(r => r.shown);
  const countSlow = r => r.intervals.filter(x => x>25).length;
  for (const [i,r] of on.entries()) {
    const control = countSlow(off[i]), changed = countSlow(r);
    totals[0] += control;
    totals[1] += changed;
    trials[1+Math.sign(changed-control)]++;
    framesPerSide += r.intervals.length;
    if (r.buildMs > 0) builds.push(r.buildMs);
    if (combinedSetup) controls.push(off[i].buildMs);
  }
  const peaks = ['draws', 'triangles', 'textures', 'geometries'].map(key =>
    [off, on].map(set => Math.max(...set.flatMap(r => r[key]))).join('/'));
  const stats = (set, key) => [.5, .95].map(q => quantile(set.flatMap(r => r[key]), q).toFixed(1)).join('/');
  const diff = [.5, .95].map(q => quantile(on.map((r, i) => quantile(r.cpu, q) - quantile(off[i].cpu, q))).toFixed(2)).join('/');
  const slow = [off, on].map(set => {
    const frames = set.flatMap(r => r.intervals);
    return (100 * frames.filter(x => x > 25).length / frames.length).toFixed(1);
  }).join('/');
  console.log('| ' + [view, mode, halls, stats(off, 'intervals'), stats(on, 'intervals'),
    stats(off, 'cpu'), stats(on, 'cpu'), diff, slow, ...peaks].join(' | ') + ' |');
}
assert(framesPerSide > 0, 'No matching route profiles');
console.log('\nSlow intervals off/on ' + totals.join('/') + ' of ' + framesPerSide +
  ' each. Pairs better/equal/worse ' + trials.join('/') + '.');
if (controls.length) console.log('Landmark + pasture median/p95 ms off/on ' +
  [controls,builds].map(set=>[.5,.95].map(q=>quantile(set,q).toFixed(2)).join('/')).join(' vs '));
else if (builds.length) console.log('Pasture construction median/p95 milliseconds ' +
  [.5,.95].map(q => quantile(builds,q).toFixed(2)).join('/') + ' over ' + builds.length + ' builds.');
