// Break down the long frames in a walking-saves.perf.ts trace (TRACE=1).
// Usage: node tests/perf/walking-trace-analyze.mjs tmp/perf/walking-trace-phone-viewport.json [minMs]
// For each `hitch` user-timing measure (a rAF gap over 40 ms) it lists the
// main-thread trace events inside it (tasks, GC, layout, GPU waits) and the
// sampled JavaScript: self time per function and inclusive time per src/ function.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
const minMs = Number(process.argv[3] ?? 100);
const { traceEvents: events } = JSON.parse(readFileSync(file, 'utf8'));

// The renderer main thread that emitted the hitch measures.
const hitchStarts = events.filter((e) => e.name === 'hitch' && (e.ph === 'b' || e.ph === 'B' || e.ph === 'X' || e.ph === 'R'));
const hitchEnds = events.filter((e) => e.name === 'hitch' && e.ph === 'e').map((e) => e.ts).sort((a, b) => a - b);
const pid = hitchStarts[0]?.pid;
const mainTid = events.find((e) => e.ph === 'M' && e.name === 'thread_name' && e.pid === pid && e.args?.name === 'CrRendererMain')?.tid;
const windows = hitchStarts.map((e) => ({ start: e.ts, end: e.ph === 'X' ? e.ts + e.dur : hitchEnds.find((ts) => ts > e.ts) }))
  .filter((w) => w.end && (w.end - w.start) / 1000 >= minMs);
console.log(`pid ${pid} main tid ${mainTid}: ${windows.length} hitches >= ${minMs} ms`);

// CPU profile samples on the main thread, as [ts, nodeId].
const nodes = new Map();
const samples = [];
const profiles = new Map();
for (const e of events) {
  if (e.pid !== pid) continue;
  if (e.name === 'Profile') profiles.set(e.id, { tid: e.tid, ts: e.args.data.startTime });
}
for (const e of events) {
  if (e.pid !== pid || e.name !== 'ProfileChunk') continue;
  const profile = profiles.get(e.id);
  if (!profile || profile.tid !== mainTid) continue;
  const data = e.args.data;
  for (const node of data.cpuProfile?.nodes ?? []) nodes.set(node.id, node);
  const ids = data.cpuProfile?.samples ?? [];
  const deltas = data.timeDeltas ?? [];
  for (let i = 0; i < ids.length; i++) { profile.ts += deltas[i] ?? 0; samples.push([profile.ts, ids[i]]); }
}
const frameName = (node) => {
  const f = node.callFrame;
  const url = f.url ? f.url.replace(/^.*?\/src\//, 'src/').replace(/\?.*$/, '') : '';
  return `${f.functionName || '(anonymous)'}${url ? ` ${url}:${f.lineNumber + 1}` : ''}`;
};

const mainEvents = events.filter((e) => e.pid === pid && e.tid === mainTid && e.ph === 'X' && e.dur);
const interesting = /GC|Scavenge|Mark|Sweep|Layout|Style|Paint|Composite|Commit|RunMicrotasks|FunctionCall|EvaluateScript|TimerFire|FireAnimationFrame|GPUTask|Wait|Decode|Compile|Parse|IndexedDB/i;
const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(1).padStart(6)} ms  ${k}`);

for (const w of windows) {
  console.log(`\n=== hitch ${((w.end - w.start) / 1000).toFixed(0)} ms at +${((w.start - windows[0].start) / 1e6).toFixed(2)} s ===`);
  const byName = new Map();
  for (const e of mainEvents) {
    const overlap = Math.min(e.ts + e.dur, w.end) - Math.max(e.ts, w.start);
    if (overlap <= 0 || !interesting.test(e.name)) continue;
    byName.set(e.name, (byName.get(e.name) ?? 0) + overlap);
  }
  console.log('trace events (nested, clipped to window):');
  for (const line of top(byName, 12)) console.log('  ' + line);
  const self = new Map(), inclusive = new Map();
  let last = null;
  for (const [ts, id] of samples) {
    if (ts < w.start || ts > w.end) continue;
    const dt = last === null ? 0 : ts - last; last = ts;
    const node = nodes.get(id); if (!node) continue;
    self.set(frameName(node), (self.get(frameName(node)) ?? 0) + dt);
    const seen = new Set();
    for (let n = node; n; n = nodes.get(n.parent)) {
      const name = frameName(n);
      if (!/ src\//.test(name) || seen.has(name)) continue;
      seen.add(name); inclusive.set(name, (inclusive.get(name) ?? 0) + dt);
    }
  }
  console.log('JS self time:');
  for (const line of top(self, 10)) console.log('  ' + line);
  console.log('src/ inclusive:');
  for (const line of top(inclusive, 12)) console.log('  ' + line);
}
