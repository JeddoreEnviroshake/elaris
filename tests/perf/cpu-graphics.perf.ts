import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

async function sample(page: Page) {
  await page.waitForTimeout(3_000);
  return page.evaluate(async () => {
    const r = (globalThis as any).__renderer3d;
    r.frameWorkTimes = new r.frameWorkTimes.constructor(2000);
    const start = performance.now();
    await new Promise<void>(resolve => {
      const step = () => { if (performance.now() - start < 5_000) requestAnimationFrame(step); else resolve(); };
      requestAnimationFrame(step);
    });
    const elapsed = performance.now() - start;
    const s = r.getSnapshot();
    return { mode: s.graphicsMode, gpu: s.graphicsDevice, drawnFPS: s.frameWork.count * 1000 / elapsed,
      width: s.renderWidth, height: s.renderHeight, draws: s.drawCalls, triangles: s.triangles,
      workP95: s.frameWork.p95Ms, firstPerson: s.firstPerson };
  });
}

test('software graphics remain usable at a full desktop viewport', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  test.skip(testInfo.project.name !== 'cpu-warp');
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openApp(page, '', 90_000);
  await waitForDebugHandles(page);
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().graphicsMode)).toBe('performance');
  expect(await page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().graphicsDevice)).toContain('Microsoft Basic Render');
  const results = [];
  for (const mode of ['quality', 'performance', 'quality', 'performance']) {
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('tab', { name: 'Settings', exact: true }).click();
    await page.getByLabel('Graphics quality', { exact: true }).selectOption(mode);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().graphicsMode)).toBe(mode);
    const result = await sample(page); results.push(result);
    if (mode === 'performance') {
      expect(result.width * result.height).toBeLessThanOrEqual(960 * 540);
      expect(await page.evaluate(() => (globalThis as any).__renderer3d.renderer.shadowMap.enabled)).toBe(false);
    }
  }
  await page.evaluate(async () => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.setRequested('first-person');
  });
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().firstPerson)).toBe(true);
  results.push(await sample(page));
  const out = path.join(process.cwd(), 'tmp', 'perf'); fs.mkdirSync(out, { recursive: true });
  await page.screenshot({ path: path.join(out, 'cpu-first-person.png') });
  expect(await page.evaluate(() => (globalThis as any).__renderer3d.firstPersonHands.root.visible)).toBe(true);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('tab', { name: 'Settings', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(out, 'cpu-settings-phone.png') });
  const bounds = await page.getByLabel('Graphics quality', { exact: true }).boundingBox();
  expect(bounds).not.toBeNull(); expect(bounds!.x).toBeGreaterThanOrEqual(0); expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => localStorage.getItem('elaris.graphics'))).toBe('performance');
  expect(errors).toEqual([]);
  fs.writeFileSync(path.join(out, 'cpu-graphics.json'), JSON.stringify(results, null, 2));
  console.table(results);
});
