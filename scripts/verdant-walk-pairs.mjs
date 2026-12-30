// node scripts/verdant-walk-pairs.mjs BASE_ROOT  (pools verdant-walk.perf.ts runs in tmp/verdant-route/v7-pairs)
import { readFileSync, readdirSync } from 'node:fs';
const base = process.argv[2], q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
const load = (root, tree, view, mode) => readdirSync(`${root}/tmp/verdant-route/v7-pairs`).filter(d => d.startsWith(tree)).sort()
  .map(d => JSON.parse(readFileSync(`${root}/tmp/verdant-route/v7-pairs/${d}/${view}-${mode}-4x/rows.json`)));
const line = rows => { const f = rows.map(r => r.ms); return `n ${f.length} p50 ${q(f, .5).toFixed(1)} p95 ${q(f, .95).toFixed(1)} p99 ${q(f, .99).toFixed(1)} max ${Math.max(...f).toFixed(0)} >25 ${(100 * f.filter(v => v > 25).length / f.length).toFixed(1)}% >50 ${f.filter(v => v > 50).length}`; };
for (const view of ['desktop', 'phone-viewport']) for (const mode of ['quality', 'performance']) {
  const sets = { old: load(base, 'base', view, mode), new: load('.', 'new', view, mode) };
  console.log(`\n## ${view} ${mode}`);
  for (const [k, runs] of Object.entries(sets)) console.log(k, line(runs.flat()), '| per run >25%', runs.map(r => (100 * r.filter(x => x.ms > 25).length / r.length).toFixed(1)).join(' '), '| >50', runs.map(r => r.filter(x => x.ms > 50).length).join(' '), '| worst', runs.map(r => Math.max(...r.map(x => x.ms)).toFixed(0)).join(' '));
  for (const leg of new Set(sets.old[0].map(r => r.leg))) { const g = k => sets[k].flat().filter(r => r.leg === leg); console.log(`  ${leg.padEnd(20)} old ${line(g('old'))}\n  ${''.padEnd(20)} new ${line(g('new'))}`); }
  for (const [k, runs] of Object.entries(sets)) runs.flatMap(rows => rows.map((r, i) => ({ r, work: { ...rows[i - 1]?.parts } }))).filter(({ r }) => r.ms > 60).sort((a, b) => b.r.ms - a.r.ms).slice(0, 10)
    .forEach(({ r, work }) => console.log(`  ${k} ${r.ms.toFixed(0)} ms ${r.leg} ${r.area} ${r.x},${r.z} ${Object.entries(work).filter(([, v]) => v >= 3).map(([n, v]) => n + ' ' + v.toFixed(0)).join(', ')}`));
}
