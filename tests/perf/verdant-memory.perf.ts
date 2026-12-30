import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// V7: does repeated travel through Verdant Reach keep growing memory? Each lap
// walks over the Elaris border both ways, then goes deep enough on each side
// that the other area is released and has to be built again.
test('memory over repeated Verdant crossings', async ({ page }, info) => {
  test.setTimeout(1_200_000);
  const laps = Number(process.env.LAPS ?? 14);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async performanceMode => {
    if (performanceMode) (await import('/src/three/graphicsSettings.ts' as string)).graphicsSettings.set('performance');
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    g.__view = (await import('/src/three/firstPersonView.ts' as string)).firstPersonView;
    enterWorldArea(scene.state, 1, 0); scene.state.player.level = 5;
    if (scene.state.currentArea.verdantMill) scene.state.regionalProgress.windmill = 'repaired';
    g.__put = (x: number, z: number, yaw: number) => { Object.assign(scene.state.player, { x: x * 16, y: z * 16 }); scene.gridMovement.lastSafe = null; scene.snapRenderPoseToState(); g.__view.look.yawDegrees = yaw; };
    g.__put(79, 85, 270); scene.beginAreaTransition();
  }, process.env.WALK_QUALITY === 'performance');
  await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);
  await page.waitForTimeout(4000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const put = (x: number, z: number, yaw: number) => page.evaluate(([x, z, yaw]) => (globalThis as any).__put(x, z, yaw), [x, z, yaw] as const);
  const released = () => page.waitForFunction(() => (globalThis as any).__renderer3d.getSnapshot().spareArea === null, undefined, { timeout: 20_000 });
  const cross = async (from: number, yaw: number, to: string) => {
    await put(from, 85, yaw);
    await page.waitForFunction(to => { const s = (globalThis as any).__renderer3d.getSnapshot(); return s.spareReady && s.spareArea === to; }, to, { timeout: 60_000 });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(to => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === to, to, { timeout: 60_000 });
    await page.waitForTimeout(700); await page.keyboard.up('KeyW');
  };
  // LEAKS=1 lists where surviving textures and render targets were made.
  if (process.env.LEAKS) await page.evaluate(() => {
    const g = globalThis as any, r = g.__renderer3d.renderer, gl = r.getContext(); g.__live = new Map(); g.__lap = 0;
    const make = gl.createTexture, drop = gl.deleteTexture;
    let object = '';
    const init = r.initTexture; r.initTexture = function (t: any) { object = `init ${t.constructor.name} ${t.name} ${t.image?.width}x${t.image?.height} format ${t.format} source ${t.image?.src ?? t.image?.constructor?.name}`; try { return init.call(this, t); } finally { object = ''; } };
    const draw = r.renderBufferDirect; r.renderBufferDirect = function (c: any, s: any, ge: any, m: any, o: any, gr: any) { const path = []; let n = o; while (n && path.length < 6) { path.push(n.name || n.type); n = n.parent; } object = `${m.type}:${m.name} ${m.map?.name ?? ''} ${m.map?.image?.width ?? ''} ${m.map?.constructor.name ?? ''} ${path.join('<')}`; try { return draw.call(this, c, s, ge, m, o, gr); } finally { object = ''; } };
    const vao = gl.createVertexArray, noVao = gl.deleteVertexArray; g.__vaos = new Map();
    gl.createVertexArray = function () { const v = vao.call(this); g.__vaos.set(v, { lap: g.__lap, object }); return v; };
    gl.deleteVertexArray = function (v: unknown) { g.__vaos.delete(v); return noVao.call(this, v); };
    gl.createTexture = function () { const t = make.call(this); g.__live.set(t, { lap: g.__lap, object, stack: (new Error().stack ?? '').split('\n').slice(2).map((l: string) => l.trim().replace(/^at /, '').replace(/\(?https?:[^ ]*\/([^/?:]+)[^:]*:(\d+):\d+\)?/, '$1:$2')).slice(0, 12).join(' < ') }); return t; };
    gl.deleteTexture = function (t: unknown) { g.__live.delete(t); return drop.call(this, t); };
  });
  const rows: Array<Record<string, number>> = [];
  for (let lap = 0; lap <= laps; lap++) {
    if (lap) {
      await page.evaluate(lap => { (globalThis as any).__lap = lap; }, lap);
      await cross(5, 90, '0,0');
      await put(80, 100, 0); await released();
      await cross(154, 270, '1,0');
      // Pass the mill, farm and orchard before measuring in the same spot.
      for (const [x, z, yaw] of [[24, 85, 300], [60, 85, 270], [101, 74, 330], [79, 85, 90]] as const) { await put(x, z, yaw); await page.waitForTimeout(400); }
      await released();
    }
    await page.waitForTimeout(800);
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
    // SNAP=dir writes heap snapshots at lap 2 and the last lap, to compare what stayed.
    if (process.env.SNAP && (lap === 2 || lap === laps)) {
      const parts: string[] = []; const add = (e: { chunk: string }) => parts.push(e.chunk);
      cdp.on('HeapProfiler.addHeapSnapshotChunk', add); await cdp.send('HeapProfiler.takeHeapSnapshot'); cdp.off('HeapProfiler.addHeapSnapshotChunk', add);
      writeFileSync(`${process.env.SNAP}/lap-${lap === 2 ? 'a' : 'b'}.heapsnapshot`, parts.join(''));
    }
    const metrics = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
    const gl = await page.evaluate(() => { const i = (globalThis as any).__renderer3d.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length }; });
    rows.push({ lap, heapMb: +(metrics.JSHeapUsedSize! / 1048576).toFixed(1), nodes: metrics.Nodes!, listeners: metrics.JSEventListeners!, ...gl });
  }
  const dir = `tmp/verdant-route/${process.env.PASS ?? 'v7-memory'}`; mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${info.project.name}.json`, JSON.stringify(rows));
  console.log(info.project.name); for (const r of rows) console.log(JSON.stringify(r));
  if (process.env.LEAKS) console.log(await page.evaluate(() => { const out: Record<string, number[]> = {}; for (const v of (globalThis as any).__live.values()) if (v.lap > 1) (out[v.object + ' || ' + v.stack] ??= []).push(v.lap); return Object.entries(out).map(([k, v]) => v.join(',') + '  ' + k).join('\n\n'); }));
  if (process.env.LEAKS) console.log(await page.evaluate(() => { const out: Record<string, number[]> = {}; for (const v of (globalThis as any).__vaos.values()) if (v.lap > 1) (out[v.object.replace(/[-\d.]+/g, '#')] ??= []).push(v.lap); return 'VERTEX ARRAYS\n' + Object.entries(out).sort((a, b) => b[1].length - a[1].length).slice(0, 25).map(([k, v]) => `${v.length} from laps ${[...new Set(v)].map(l => `${l}:${v.filter(x => x === l).length}`).join(' ')}  ${k}`).join('\n'); }));
  const half = rows.slice(Math.ceil(rows.length / 2)), n = half.length, mean = (k: string) => half.reduce((s, r) => s + r[k]!, 0) / n;
  const slope = (k: string) => half.reduce((s, r) => s + (r.lap! - mean('lap')) * (r[k]! - mean(k)), 0) / half.reduce((s, r) => s + (r.lap! - mean('lap')) ** 2, 0);
  console.log(`growth per lap over the second half: heap ${slope('heapMb').toFixed(2)} MB, geometries ${slope('geometries').toFixed(2)}, textures ${slope('textures').toFixed(2)}, programs ${slope('programs').toFixed(2)}, nodes ${slope('nodes').toFixed(1)}`);
  expect(slope('geometries')).toBeLessThan(1);
  expect(slope('textures')).toBeLessThan(.5);
});
