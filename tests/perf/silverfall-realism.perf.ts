import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';

// Same seed, time, viewpoints and hardware for before/after material reviews.
test('Elaris to Silverfall surface review and render budget', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    // This existing optional-rig warning also occurs in the unmodified baseline.
    if (message.type() === 'error' && message.text() !== 'THREE.Object3D.add: object not an instance of THREE.Object3D. undefined') errors.push(message.text());
  });
  await openApp(page, 'graphics=quality', 60000); await waitForDebugHandles(page);
  const stage = process.env.ART_STAGE ?? 'after';
  const out = path.join(process.cwd(), 'tmp', 'silverfall-realism', stage, info.project.name);
  fs.mkdirSync(out, { recursive: true });
  const measurements = [];
  const stops = [
    { name: 'north-road', areaY: 0, x: 80, z: 28, elevation: 0, yaw: 0 },
    { name: 'trailhead', areaY: -1, x: 62, z: 127, elevation: 0, yaw: 0 },
    { name: 'cliff', areaY: -1, x: 57, z: 122, elevation: 0, yaw: 0 },
    { name: 'shore', areaY: -1, x: 80, z: 125, elevation: 0, yaw: -45 },
    { name: 'overlook', areaY: -1, x: 119, z: 66, elevation: 6600, yaw: 180 },
  ];
  for (const stop of stops) {
    if (process.env.ART_STOPS && !process.env.ART_STOPS.split(',').includes(stop.name)) continue;
    const fixture = createInitialState(731); fixture.onboarding = createOpeningChapter(731, true);
    if (stop.areaY) enterWorldArea(fixture, 0, stop.areaY);
    fixture.player.x = stop.x * 16; fixture.player.y = stop.z * 16;
    fixture.player.elevation = stop.elevation; fixture.tick = 1800;
    fixture.raiders = []; fixture.wildCreatures = []; fixture.gameBalance.outlands.sitesPerArea = 0;
    await page.evaluate(state => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      Object.assign(scene.state, state); scene.gridMovement.lastSafe = null;
      scene.snapRenderPoseToState(); scene.beginAreaTransition();
    }, fixture);
    await page.waitForFunction(key => {
      const r = (globalThis as any).__renderer3d;
      return r.areaKey === key && !r.areaPreparing && !(globalThis as any).__game.scene.getScene('world').transitioningArea;
    }, `0,${stop.areaY}`);
    await expect.poll(() => page.evaluate(() => {
      const p = (globalThis as any).__game.scene.getScene('world').state.player;
      return [Math.round(p.x / 16), Math.round(p.y / 16)];
    })).toEqual([stop.x, stop.z]);
    const banner = page.getByTestId('quest-complete-banner');
    if (await banner.isVisible()) await banner.click();
    for (const mode of ['overhead', 'first-person']) {
      await page.evaluate(async ({ mode, yaw }) => {
        const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
        firstPersonView.setRequested(mode);
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        firstPersonView.look.yawDegrees = yaw; firstPersonView.look.pitchDegrees = -15;
      }, { mode, yaw: stop.yaw });
      await page.waitForFunction(fp => (globalThis as any).__renderer3d.getSnapshot().firstPerson === fp, mode === 'first-person');
      await page.waitForTimeout(1800);
      if (await banner.isVisible()) await banner.click();
      await page.screenshot({ path: path.join(out, `${stop.name}-${mode}.png`) });
      const stats = await page.evaluate(async () => {
        const r = (globalThis as any).__renderer3d;
        const gl = r.renderer.getContext() as WebGL2RenderingContext;
        const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        const queries: WebGLQuery[] = []; const render = r.finish.render;
        let frame = 0;
        if (timer) r.finish.render = function() {
          const query = ++frame % 8 === 0 ? gl.createQuery() : null;
          if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          render.call(this);
          if (query) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(query); }
        };
        const deltas: number[] = [];
        await new Promise<void>(resolve => {
          let previous = performance.now(); const end = previous + 1200;
          const sample = (time: number) => {
            deltas.push(time - previous); previous = time;
            if (time < end) requestAnimationFrame(sample); else resolve();
          }; requestAnimationFrame(sample);
        });
        r.finish.render = render;
        const gpuTimes = queries.filter(query => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))
          .map(query => gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6).sort((a, b) => a - b);
        const gpuP50 = timer && !gl.getParameter(timer.GPU_DISJOINT_EXT) ? gpuTimes[Math.floor(gpuTimes.length * .5)] ?? null : null;
        queries.forEach(query => gl.deleteQuery(query));
        deltas.shift(); deltas.sort((a, b) => a - b);
        const s = r.getSnapshot();
        return { draws: s.drawCalls, triangles: s.triangles, frameP50: deltas[Math.floor(deltas.length * .5)],
          frameP95: deltas[Math.floor(deltas.length * .95)], gpu: s.graphicsDevice,
          textures: r.renderer.info.memory.textures, geometries: r.renderer.info.memory.geometries, gpuP50 };
      });
      measurements.push({ stop: stop.name, mode, ...stats });
      expect(stats.draws).toBeLessThan(850);
      expect(stats.triangles).toBeLessThan(1500000);
    }
  }
  fs.writeFileSync(path.join(out, 'measurements.json'), JSON.stringify(measurements, null, 2));
  console.table(measurements.map(({ gpu: _gpu, ...measurement }) => measurement));
  expect(errors).toEqual([]);
});
