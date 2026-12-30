import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Keep the same cameras across Blender revisions. Run each revision with a
// separate PASS label. The legacy ?shopModels=0 comparison uses older kit art.
const positions: Record<string, [number, number, number, number]> = {
  street: [93, 84.6, 180, -4], produce: [91.85, 86.25, 155, -5],
  close: [90.1, 87.23, 194, -24], cart: [94.5, 86.35, 200, -5],
  homes: [86, 97.6, 180, 6], vine: [98.1, 86.5, 210, 7],
  market: [82.2, 88.4, 178, 6], awning: [79.4, 90.4, 192, 2],
  bread: [79.75, 90.1, 179, -26], greens: [84.95, 90.1, 180, -26],
  shopfront: [84.25, 88.6, 165, -1], rack: [77.6, 81.75, 3, -17],
  tavi: [82.2, 94.5, 189, -4], produceInside: [82.0, 94.9, 92, -13],
  forge: [75.7, 85.6, 0, 12], steel: [77.1, 82.25, 358, -2],
  hearth: [73.1, 81.4, 354, -4], counter: [82, 96.3, 8, 4],
  anvil: [74.73, 82.4, 20, -21], tools: [72.6, 81.6, 310, -19],
  embers: [73.05, 81.45, 346, -24],
  grove: [53, 84.8, 5, 4], approach: [54, 85, -90, 5],
};
const names = process.env.VIEWS?.split(',') ?? Object.keys(positions);
const count = Number(process.env.SAMPLES ?? 120);
const pass = process.env.PASS ?? 'latest';
const modes = (process.env.MODES ?? 'quality,performance').split(',');

test('street to the forge, frame intervals and appearance', async ({ page }, info) => {
  const out = `tmp/realism/${pass}/${info.project.name}`;
  mkdirSync(out, { recursive: true });
  const errors: string[] = [];
  if (process.env.REFERENCE) {
    await page.route('**/assets/3d/**', async route => {
      const name = new URL(route.request().url()).pathname.split('/assets/3d/')[1]!;
      const file = `${process.env.REFERENCE}/${name}`;
      if (existsSync(file)) await route.fulfill({ path: file });
      else await route.continue();
    });
  }
  const rate = Number(process.env.THROTTLE ?? 1);
  if (rate > 1) {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate });
  }
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID|did not load/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  const at = performance.now();
  await openApp(page, 'render=3d&graphics=' + modes[0]);
  await waitForDebugHandles(page);
  writeFileSync(out + '/start.json', JSON.stringify({ rate, debugReadyMs: Math.round(performance.now() - at) }));
  const result: Record<string, unknown> = {};
  for (const mode of modes) for (const name of names) {
    if (!positions[name]) throw new Error('Unknown view ' + name);
    const capture = await page.evaluate(async ({ mode, position, count }) => {
      const root = globalThis as any, r = root.__renderer3d;
      const scene = root.__game.scene.getScene('world');
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      // The URL only selects the initial preference. Switch the active renderer too.
      const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
      graphicsSettings.set(mode);
      view.setThirdPerson(false);
      const [x,z,yaw,pitch] = position;
      Object.assign(scene.state.player, { x: x * 16, y: z * 16 });
      scene.gridMovement.lastSafe = null;
      scene.snapRenderPoseToState();
      Object.assign(view.look, { yawDegrees: yaw, pitchDegrees: pitch });
      const tick = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
      const wait = performance.now() + 950;
      while (performance.now() < wait) await tick();
      const finish = r.finish, draw = finish.render;
      const gl = r.renderer.getContext() as WebGL2RenderingContext;
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      const pending: WebGLQuery[] = [], gpu: number[] = [], cpu: number[] = [], frames: number[] = [];
      const calls: number[] = [], tris: number[] = [];
      const drain = () => {
        if (!timer) return;
        if (gl.getParameter(timer.GPU_DISJOINT_EXT)) for (const q of pending.splice(0)) gl.deleteQuery(q);
        while (pending.length && gl.getQueryParameter(pending[0]!, gl.QUERY_RESULT_AVAILABLE)) {
          const q = pending.shift()!;
          gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(q);
        }
      };
      let png = '', last = 0;
      // Performance presents only every other callback at 60 Hz. Sample actual draws.
      finish.render = function () {
        if (!png) { draw.call(this); png = r.renderer.domElement.toDataURL('image/png'); return; }
        const query = timer && gl.createQuery();
        if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
        const start = performance.now();
        draw.call(this);
        cpu.push(performance.now() - start);
        if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push(query); }
        if (last) frames.push(r.lastFrameAt - last);
        last = r.lastFrameAt;
        calls.push(finish.stats.drawCalls);
        tris.push(finish.stats.triangles);
      };
      try {
        while (!png || frames.length < count) { await tick(); drain(); }
      } finally { finish.render = draw; }
      for (let i=0; i<10 && pending.length; i++) { await tick(); drain(); }
      for (const q of pending) gl.deleteQuery(q);
      const q = (values: number[], fraction: number) => values.length ?
        +[...values].sort((a,b) => a-b)[Math.ceil(fraction * values.length)-1]!.toFixed(2) : null;
      const stats = (v: number[]) => [q(v,.5),q(v,.95),q(v,1)];
      const snap = r.getSnapshot();
      return { png, metrics: { device: snap.graphicsDevice, mode: snap.graphicsMode, seed: scene.state.seed,
        pixels: [snap.renderWidth,snap.renderHeight], draws: stats(calls), triangles: stats(tris),
        cpu: stats(cpu), gpu: stats(gpu), intervals: stats(frames), stalls: frames.filter(t=>t>50).length,
        programs: r.renderer.info.programs.length, ...r.renderer.info.memory }, cpu, gpu, frames, calls, tris };
    }, { position: positions[name], mode, count });
    const { png, ...numbers } = capture;
    expect(numbers.metrics.mode).toBe(mode);
    const key = mode + '-' + name;
    writeFileSync(out + '/' + key + '.png', Buffer.from(png.split(',')[1]!, 'base64'));
    result[key] = numbers;
    console.log(key, JSON.stringify(numbers.metrics));
    writeFileSync(out + '/frames.json', JSON.stringify(result));
  }
  expect(errors).toEqual([]);
});
