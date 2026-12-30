import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Phase 0 frame graph check: it appears with ?frames=1, fills while sprinting, names a stall by its phase,
// is remembered, and ?frames=0 removes it. Screenshots go to the test output folder.
// Run: npx playwright test -c tests/perf/playwright.perf.config.ts frame-graph --project=phone-viewport
test('frame graph shows on ?frames=1', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d&frames=1');
  await waitForDebugHandles(page);
  const graph = page.locator('canvas[data-frame-graph]');
  await expect(graph).toHaveCount(1);
  await page.locator('canvas').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Shift');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(4000); await page.keyboard.up('KeyW');
  // A forced 80 ms stall inside a measured phase should be tagged with that phase.
  await page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    // Inside the HUD refresh, which the graph times as "hud".
    const refresh = scene.hud.refresh; let once = true;
    scene.hud.refresh = function (...args: unknown[]) { if (once) { once = false; const end = performance.now() + 80; while (performance.now() < end) { /* stall */ } } return refresh.apply(this, args); };
    scene.hudDirty = true; scene.lastHudRefreshAt = Number.NEGATIVE_INFINITY;
  });
  await page.waitForTimeout(500);
  const spikes = await page.evaluate(async () => (await import('/src/ui/frameGraph.ts' as string)).frameGraphSpikes());
  console.log(`SPIKES ${JSON.stringify(spikes)}`);
  expect(spikes.some((spike: string) => /^hud (7|8|9)\d$/.test(spike))).toBe(true);
  const gpu = await page.evaluate(() => {
    const gl = (globalThis as any).__renderer3d.renderer.getContext();
    return !!gl.getExtension('EXT_disjoint_timer_query_webgl2');
  });
  await page.screenshot({ path: info.outputPath('frame-graph-page.png') });
  await graph.screenshot({ path: info.outputPath('frame-graph.png') });
  // Remembered across reloads, and ?frames=0 turns it off.
  await openApp(page, 'render=3d'); await waitForDebugHandles(page);
  await expect(page.locator('canvas[data-frame-graph]')).toHaveCount(1);
  await openApp(page, 'render=3d&frames=0'); await waitForDebugHandles(page);
  await page.waitForTimeout(1500);
  await expect(page.locator('canvas[data-frame-graph]')).toHaveCount(0);
  console.log(`FRAME GRAPH gpuTimer=${gpu} errors=${errors.length} ${errors.join(' | ')} out=${info.outputPath('frame-graph.png')}`);
  expect(errors).toEqual([]);
});
