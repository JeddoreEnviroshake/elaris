import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Compare the old pipeline and the bounded pipeline in one world/session.
// Device scale emulates a large Windows desktop at 150% display scaling.
test.use({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1.5 });
test('desktop render budget comparison', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openApp(page, '', 60_000);
  await waitForDebugHandles(page);
  await page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.state.player.x = 80 * 16 + 8;
    scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState();
  });
  const results = [];
  for (const view of ['overhead', 'first-person'] as const) {
    await page.evaluate(async view => {
      const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
      firstPersonView.setRequested(view);
    }, view);
    await page.waitForFunction(firstPerson => (globalThis as any).__renderer3d.getSnapshot().firstPerson === firstPerson,
      view === 'first-person');
    // Repeating the old configuration after the new one exposes warm-up bias.
    for (const legacy of [true, false, true, false]) {
      await page.evaluate(legacy => {
        const r = (globalThis as any).__renderer3d;
        for (const target of [r.finish.composer.renderTarget1, r.finish.composer.renderTarget2]) {
          target.resolveDepthBuffer = legacy;
          target.resolveStencilBuffer = legacy;
          target.dispose();
        }
        r.resize();
        if (legacy) {
          r.renderer.setPixelRatio(1.5);
          r.finish.resize(2560, 1440);
        }
      }, legacy);
      await page.waitForTimeout(3_000);
      const result = await page.evaluate(async () => {
        const r = (globalThis as any).__renderer3d;
        r.frameWorkTimes = new r.frameWorkTimes.constructor(2_000);
        const deltas: number[] = [];
        await new Promise<void>(resolve => {
          let previous = performance.now();
          const end = previous + 4_000;
          const sample = (time: number): void => {
            deltas.push(time - previous); previous = time;
            if (time < end) requestAnimationFrame(sample); else resolve();
          };
          requestAnimationFrame(sample);
        });
        deltas.shift();
        const snapshot = r.getSnapshot();
        const sorted = [...deltas].sort((a, b) => a - b);
        return {
          gpu: snapshot.graphicsDevice, width: snapshot.renderWidth, height: snapshot.renderHeight,
          fps: 1000 * deltas.length / deltas.reduce((sum, delta) => sum + delta, 0),
          frameP95: sorted[Math.floor(sorted.length * .95)], work: snapshot.frameWork,
          draws: snapshot.drawCalls, firstPerson: snapshot.firstPerson,
        };
      });
      if (!legacy) expect(result.width * result.height).toBeLessThanOrEqual(2560 * 1440);
      expect(result.firstPerson).toBe(view === 'first-person');
      results.push({ view, pipeline: legacy ? 'legacy' : 'bounded', ...result });
    }
  }
  const out = path.join(process.cwd(), 'tmp', 'perf');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'desktop-render-budget.json'), JSON.stringify(results, null, 2));
  await page.screenshot({ path: path.join(out, 'desktop-render-budget.png') });
  console.table(results.map(r => ({ view: r.view, pipeline: r.pipeline, fps: r.fps.toFixed(1),
    workP50: r.work.p50Ms, workP95: r.work.p95Ms, resolution: `${r.width}×${r.height}`, draws: r.draws })));
});
