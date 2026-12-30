import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';

const PAD = '[data-dpad-base]';
const player = () => {
  const { x, y } = (globalThis as any).__game.scene.getScene('world').state.player;
  return { x, y };
};

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('draws no joystick, and a drag on the lower left still walks', async ({ page }, info) => {
    await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
    await openApp(page, 'render=3d');
    await waitForDebugHandles(page);
    await expect(page.locator(PAD)).toBeHidden();
    const cdp = await page.context().newCDPSession(page);
    const before = await page.evaluate(player);
    const x = 90, y = 660;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + 45 }] });
    await expect.poll(async () => {
      const now = await page.evaluate(player);
      return Math.hypot(now.x - before.x, now.y - before.y);
    }).toBeGreaterThan(8);
    await expect(page.locator(PAD)).toBeHidden();
    await page.screenshot({ path: info.outputPath('phone.png'), scale: 'css' });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(500);
    const stopped = await page.evaluate(player);
    await page.waitForTimeout(500);
    expect(await page.evaluate(player)).toEqual(stopped);
  });
});

test('desktop draws no joystick and the lower left belongs to the world', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await expect(page.locator(PAD)).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.elementFromPoint(90, innerHeight - 90)?.tagName)).toBe('CANVAS');
});
