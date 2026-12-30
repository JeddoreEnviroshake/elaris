import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

// Record separately so video encoding does not affect the performance comparison.
test.use({ video: process.env.FROSTMERE_VIDEO ? { mode: 'on', size: { width: 412, height: 840 } } : 'off' });

test('Frostmere touch crossing and free return', async ({ page }, info) => {
  test.skip(!info.project.use.hasTouch);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await page.goto('/?render=3d&frostmere=bridge');
  await page.waitForFunction(() => document.documentElement.dataset.frostmerePlaytest, undefined, { timeout: 30000 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const walk = async (target: number, dir: number) => {
    const box = (await page.locator('[data-move-zone]').boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dir * 38 }] });
    try {
      await page.waitForFunction(([goal, sign]) => {
        const p = (globalThis as any).__game.scene.getScene('world').state.player;
        return (p.y / 16 - goal!) * sign! >= 0;
      }, [target, dir], { timeout: 9000 });
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  };
  await page.waitForTimeout(1000);
  await page.screenshot({ path: info.outputPath('bridge.png'), scale: 'css' });
  const cast = page.locator('[data-magic-attack]');
  await page.evaluate(() => {
    const intervals: number[] = [];
    (globalThis as any).__crossingFrames = intervals;
    let last = 0;
    requestAnimationFrame(function sample(t) {
      if (last) intervals.push(t - last);
      last = t;
      if (intervals.length < 1800) requestAnimationFrame(sample);
    });
  });
  await cast.tap();
  await walk(84, -1);
  await cast.tap();
  const action = page.locator('[data-action-button]');
  await expect(action).toContainText('Ring bell');
  await action.tap();
  await page.waitForFunction(() => (globalThis as any).__renderer3d.world.previewSpan.visible);
  await walk(122, 1);
  const frames = await page.evaluate(() => (globalThis as any).__crossingFrames);
  writeFileSync(info.outputPath('touch-crossing-frames.json'), JSON.stringify(frames));
  await page.screenshot({ path: info.outputPath('beach.png'), scale: 'css' });
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.frostmerePlaytest, undefined, { timeout: 30000 });
  expect(await page.evaluate(() => {
    const g = globalThis as any;
    return !!g.__game.scene.getScene('world').state.currentArea.previewBridge || !!g.__controller;
  })).toBe(false);
  expect(errors).toEqual([]);
});
