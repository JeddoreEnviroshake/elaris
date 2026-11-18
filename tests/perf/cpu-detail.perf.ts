import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('compare simpler lighting, scenery batches and distant tree detail on the CPU', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'cpu-warp'); test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /THREE|shader|GL_INVALID/i.test(message.text())) errors.push(message.text()); });
  await openApp(page, 'graphics=performance', 90_000); await waitForDebugHandles(page);
  const out = path.join(process.cwd(), 'tmp', 'perf'); fs.mkdirSync(out, { recursive: true });
  const results = [];
  for (const area of [{ x: 0, y: 0, name: 'town' }, { x: 2, y: 0, name: 'forest' }]) {
    await page.evaluate(async area => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      if (scene.state.currentArea.x !== area.x || scene.state.currentArea.y !== area.y) {
        const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
        enterWorldArea(scene.state, area.x, area.y); scene.beginAreaTransition();
      }
      // Sylvaren's centre is inside the Arcanum; sample actual forest outside
      // the settlement so this case exercises distant resource-tree detail.
      const tile = area.name === 'forest' ? 40 : 80;
      scene.state.player.x = tile * 16 + 8; scene.state.player.y = tile * 16 + 8; scene.snapRenderPoseToState();
    }, area);
    await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);
    for (const view of ['overhead', 'first-person']) {
      await page.evaluate(async view => {
        const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
        firstPersonView.setRequested(view);
      }, view);
      await page.waitForFunction(view => (globalThis as any).__renderer3d.getSnapshot().firstPerson === (view === 'first-person'), view);
      for (const improved of [false, true]) {
        await page.evaluate(improved => { (globalThis as any).__renderer3d.finish.performanceScene.enabled = improved; }, improved);
        await page.waitForTimeout(3_000);
        const sample = await page.evaluate(async () => {
          const r = (globalThis as any).__renderer3d;
          r.frameWorkTimes = new r.frameWorkTimes.constructor(2000);
          const start = performance.now();
          await new Promise<void>(resolve => {
            const frame = (): void => { if (performance.now() - start < 4_000) requestAnimationFrame(frame); else resolve(); };
            requestAnimationFrame(frame);
          });
          const elapsed = performance.now() - start, s = r.getSnapshot();
          return { fps: s.frameWork.count * 1000 / elapsed, draws: s.drawCalls, triangles: s.triangles,
            workP50: s.frameWork.p50Ms, workP95: s.frameWork.p95Ms, width: s.renderWidth, height: s.renderHeight };
        });
        results.push({ area: area.name, view, version: improved ? 'improved' : 'previous', ...sample });
        if (improved) await page.screenshot({ path: path.join(out, `cpu-detail-${area.name}-${view}.png`) });
      }
    }
  }
  fs.writeFileSync(path.join(out, 'cpu-detail.json'), JSON.stringify(results, null, 2));
  console.table(results); expect(errors).toEqual([]);
});
