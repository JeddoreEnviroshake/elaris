import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

/** The hotbar's third page: consumables fill it from the Bag and are used in place. Dev server only (it seeds through __game). */
type Debug = { __game: { scene: { getScene(key: string): { state: GameState; refreshHudNow(): void } } } };

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }, { width: 700, height: 390 }]) {
  test(`drinks a potion from the Items page at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize(viewport);
    await openApp(page, 'render=3d', 60_000);
    await waitForDebugHandles(page);
    await page.evaluate(() => {
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world'), s = scene.state;
      s.wildCreatures = []; s.raiders = [];
      s.player.hp = 1;
      Object.assign(s.inventory, { 'minor-health-potion': 1, 'greater-mana-potion': 2, 'minor-stamina-potion': 1, berry: 3, 'taming-snare': 1 });
      scene.refreshHudNow();
    });
    const toggle = page.locator('[data-hotbar-page-toggle]');
    await expect(toggle).toHaveText('Tools 1/3');
    if (viewport.width === 1280) { await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); }
    else { await toggle.click(); await toggle.click(); }
    await expect(toggle).toHaveText('Items 3/3');
    const bar = page.getByRole('toolbar', { name: 'Hotbar', exact: true });
    await expect(bar.locator('[data-hotbar-item]')).toHaveCount(5);
    await page.screenshot({ path: `output/hotbar-items-${viewport.width}.png` });
    await bar.screenshot({ path: `output/hotbar-items-bar-${viewport.width}.png` });
    const potion = bar.locator('[data-hotbar-item="minor-health-potion"]');
    if (viewport.width === 1280) await page.keyboard.press((await potion.getAttribute('aria-label'))!.match(/slot (\d)/)![1]!);
    else await potion.click();
    await expect(potion).toHaveAccessibleName(/Minor Health Potion ×0/);
    expect(await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.hp)).toBeGreaterThan(1);
    // With no creature about, a berry heals too, once the shared cooldown is over.
    await page.evaluate(() => {
      const s = (globalThis as unknown as Debug).__game.scene.getScene('world').state;
      s.wildCreatures = []; s.player.hp = 1; s.townServices.potionReadyTick = 0;
    });
    await bar.locator('[data-hotbar-item="berry"]').click();
    await expect(page.getByText(/Berry: \+\d+ HP/).first()).toBeVisible();
    expect(await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.hp)).toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });
}
