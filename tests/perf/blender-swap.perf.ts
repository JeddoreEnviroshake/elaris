import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openApp, waitForDebugHandles } from '../e2e/app';

// A paired test in a single running game. Keep the town, camera, browser,
// shaders and characters. Change only the visible Blender geometry and scale.
const model = process.env.MODEL ?? 'street';
const pass = process.env.PASS ?? model;
const mode = process.env.MODE ?? 'performance';
const rate = Number(process.env.THROTTLE ?? 4);
const blocks = Number(process.env.BLOCKS ?? 20);
const poses: Record<string, number[][]> = {
  street: [[93, 84.6, 180, -4], [91.85, 86.25, 155, -5], [94.5, 86.35, 200, -5]],
  market: [[82.2, 88.4, 178, 6], [79.4, 90.4, 192, 2]],
  weaponsmith: [[75.7, 85.6, 0, 12], [77.1, 82.25, 358, -2], [73.1, 81.4, 354, -4]],
};

test('same world, alternate previous and revised geometry', async ({ page }, info) => {
  test.skip(!process.env.MODEL, 'Supply the name of a revised game model and a local reference.');
  const ref = resolve(process.env.REFERENCE ?? 'tmp/realism/base', 'elaris-town', model + '.glb');
  await page.route('**/__original.glb', route => route.fulfill({ path: ref, contentType: 'model/gltf-binary' }));
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d&graphics=' + mode);
  await waitForDebugHandles(page);
  await page.evaluate(async mode => {
    const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
    graphicsSettings.set(mode);
  }, mode);
  if (rate > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  }
  const data = await page.evaluate(async ({ model, spots, blocks }) => {
    const g = globalThis as any, r = g.__renderer3d, world = g.__game.scene.getScene('world');
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const { originalModel } = await import('/tests/perf/modelComparison.ts' as string);
    const original = await originalModel();
    const parts = model === 'street' ? ['stalls','homes'] : ['whole'];
    const swap = parts.map(name => {
      const node = r.worldRoot.getObjectByName(model + '.' + name);
      if (!node) throw new Error('Missing world mesh ' + model + '.' + name);
      return { node, source: [original.getObjectByName(name), { geometry: node.geometry, scale: node.scale.clone() }] };
    });
    const use = (i: number) => {
      for (const { node, source } of swap) {
        node.geometry = source[i].geometry;
        node.scale.copy(source[i].scale);
      }
    };
    const next = () => new Promise(requestAnimationFrame);
    const rows = [];
    const scene = r.scene, finish = r.finish, draw = finish.render;
    const matrix = scene.updateMatrixWorld, render = r.renderer.render;
    const q = (v: number[], f: number) => +[...v].sort((a,b)=>a-b)[Math.ceil(v.length * f)-1]!.toFixed(2);
    for (const [x,z,yaw,pitch] of spots) {
      Object.assign(world.state.player, { x:x!*16, y:z!*16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      Object.assign(view.look, { yawDegrees:yaw, pitchDegrees:pitch });
      for (let i=0; i<60; i++) { use((i>>3) % 2); await next(); }
      const sequence = [0,1,1,0];
      const frames: { version: number; cpu: number; interval: number; matrix: number; submit: number; draws: number }[] = [];
      let previous = 0, version = 0, transforms = 0, submitted = 0, index = 0;
      scene.updateMatrixWorld = function (...args: unknown[]) {
        const start = performance.now();
        matrix.apply(this, args);
        transforms += performance.now() - start;
      };
      r.renderer.render = function (...args: unknown[]) {
        const start = performance.now();
        render.apply(this, args);
        submitted += performance.now() - start;
      };
      try {
        finish.render = function () {
          const k = index++ % 16;
          if (k === 0) { version = sequence[Math.floor((index-1)/16)%4]!; use(version); }
          transforms = submitted = 0;
          const now = performance.now(), t = r.lastFrameAt;
          draw.call(this);
          const cpu = performance.now() - now;
          if (k > 0) frames.push({ version, cpu, interval: t-previous, matrix: transforms, submit: submitted, draws: finish.stats.drawCalls });
          previous = t;
        };
        while (index < blocks * 16) await next();
      } finally {
        finish.render = draw; scene.updateMatrixWorld = matrix; r.renderer.render = render; use(1);
      }
      const summary = [0,1].map(version => {
        const a = frames.filter(s=>s.version === version);
        const stats = (key: keyof typeof frames[number]) => [q(a.map(v=>v[key]),.5), q(a.map(v=>v[key]),.95)];
        return { draws: stats('draws'), cpu: stats('cpu'), matrix: stats('matrix'), submit: stats('submit'),
          interval: stats('interval'), long: a.filter(v=>v.interval>42).length, stalls: a.filter(v=>v.interval>50).length };
      });
      rows.push({ x, z, summary, frames });
    }
    return rows;
  }, { model, spots: poses[model]!, blocks });
  const out = 'tmp/realism/' + pass + '/' + info.project.name;
  mkdirSync(out, { recursive: true });
  writeFileSync(out + '/' + mode + '-swap.json', JSON.stringify({ model, rate, data }));
  console.log(JSON.stringify(data.map(d=>d.summary)));
  expect(errors).toEqual([]);
});
