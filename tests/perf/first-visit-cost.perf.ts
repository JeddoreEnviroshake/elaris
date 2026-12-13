import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Open-world Phase 2 probe: what a first visit's slow first frames are made
 * of. Counts shader programs, textures and geometries the renderer gains on
 * an area change, and times the first frames after it.
 */
test('first visit cost', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openApp(page, ['render=3d', process.env.PERF_QUERY].filter(Boolean).join('&'));
  await waitForDebugHandles(page);
  const rows: string[] = [];
  for (const [x, y] of [[1, 0], [2, 0], [1, 0], [0, 0], [-1, 1]] as const) {
    const result = await page.evaluate(async ({ x, y }) => {
      const g = globalThis as any;
      const scene = g.__game.scene.getScene('world');
      const renderer = g.__renderer3d;
      const gl = renderer.renderer as any;
      const before = { programs: gl.info.programs.length, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries };
      const areas = await import('/src/simulation/areas.ts' as string);
      const frames: number[] = [];
      const original = renderer.renderFrameNow;
      renderer.renderFrameNow = function (time: number) {
        const startedAt = performance.now();
        try { return original.call(this, time); } finally { if (frames.length < 400) frames.push(performance.now() - startedAt); }
      };
      areas.enterWorldArea(scene.state, x, y);
      scene.snapRenderPoseToState();
      scene.beginAreaTransition();
      await new Promise<void>((resolve) => { const poll = () => (!scene.transitioningArea ? resolve() : setTimeout(poll, 20)); poll(); });
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      renderer.renderFrameNow = original;
      const after = { programs: gl.info.programs.length, textures: gl.info.memory.textures, geometries: gl.info.memory.geometries };
      const lights: Record<string, number> = {};
      renderer.scene.traverse((o: any) => { if (o.isLight) { const k = `${o.type}${o.castShadow ? '*' : ''}${o.visible ? '' : '(hidden)'}`; lights[k] = (lights[k] ?? 0) + 1; } });
      const unlit: string[] = [];
      renderer.scene.traverse((o: any) => { if (!o.userData?.pooledLight) return; let n = o.parent, path = []; let hidden = ''; while (n) { path.push(n.name || n.type); if (!n.visible && !hidden) hidden = n.name || n.type; n = n.parent; } if (hidden || o.intensity <= 0 || o.userData.lit === false) unlit.push(`${path.slice(0, 3).join('<')} hidden-by=${hidden || '-'} i=${o.intensity}`); });
      const slow = frames.map((ms, index) => [index, ms] as const).filter(([, ms]) => ms > 40);
      return {
        name: scene.state.currentArea.name as string,
        programs: after.programs - before.programs, programsTotal: after.programs,
        textures: after.textures - before.textures, geometries: after.geometries - before.geometries,
        lights: Object.entries(lights).map(([k, n]) => `${k}×${n}`).join(' ')
          + (unlit.length ? ` · unlit: ${unlit.join('; ')}` : '') + ` · pool lit ${renderer.lightPool.lights.filter((l: any) => l.intensity > 0).length}/${renderer.lightPool.lights.length} of ${renderer.lightPool.liveDescriptors} sources`,
        slow: slow.map(([index, ms]) => `#${index}:${ms.toFixed(0)}`).join(' '),
      };
    }, { x, y });
    rows.push(`| ${result.name} | +${result.programs} (${result.programsTotal}) | ${result.textures >= 0 ? '+' : ''}${result.textures} | ${result.geometries >= 0 ? '+' : ''}${result.geometries} | ${result.lights} | ${result.slow} |`);
  }
  console.log('\n| Destination | New shader programs (total) | Textures Δ | Geometries Δ | Lights | Frames over 40 ms (#index:ms) |');
  console.log('|---|---|---|---|---|---|');
  for (const row of rows) console.log(row);
});
