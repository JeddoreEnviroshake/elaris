import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';

/** Highest the player gets in the next moments, in the simulation's elevation units. */
async function watchJump(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScenes(true).find((entry: any) => entry.state?.player);
    const watch = { peak: 0 };
    (globalThis as any).__jumpWatch = watch;
    const sample = (): void => {
      if ((globalThis as any).__jumpWatch !== watch) return;
      watch.peak = Math.max(watch.peak, scene.state.player.elevation ?? 0);
      requestAnimationFrame(sample);
    };
    sample();
  });
}
const jumped = (page: Page) => page.evaluate(() => (globalThis as any).__jumpWatch.peak as number);

test('Space jumps after the Menu was clicked and never reopens it', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  const menuButton = page.getByRole('button', { name: 'Menu', exact: true });
  const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });

  for (const [close, space] of [['Close', 'Space'], ['Escape', 'Space'], ['Close', 'Shift+Space']] as const) {
    await test.step(`${close}, then ${space}`, async () => {
      await menuButton.click();
      await expect(menu).toBeVisible();
      if (close === 'Escape') await page.keyboard.press('Escape');
      else await menu.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(menu).toBeHidden();
      // The menu ignores a reopen within 450 ms of closing.
      await page.waitForTimeout(600);
      await watchJump(page);
      await page.keyboard.press(space, { delay: 80 });
      await expect.poll(() => jumped(page)).toBeGreaterThan(0);
      await expect(menu).toBeHidden();
      await expect(menuButton).not.toBeFocused();
      await page.waitForTimeout(1200);
    });
  }
});
