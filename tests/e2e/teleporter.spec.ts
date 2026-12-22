import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

/** Using the Teleporter from the hotbar, on the map, in the running game. Dev server only (it seeds through __game). */
type Debug = { __game: { scene: { getScene(key: string): { state: GameState; refreshHudNow(): void } } } };

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`teleports to a confirmed map spot at ${viewport.width}px`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize(viewport);
    await openApp(page, 'render=3d', 60_000);
    await waitForDebugHandles(page);
    await page.evaluate(() => {
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
      scene.state.inventory.teleporter = 1; scene.state.inventoryStacks.teleporter = [1];
      scene.refreshHudNow();
    });
    const where = () => page.evaluate(() => {
      const { currentArea, player, inventory } = (globalThis as unknown as Debug).__game.scene.getScene('world').state;
      return { key: currentArea.key, x: Math.floor(player.x / 16), y: Math.floor(player.y / 16), left: inventory.teleporter };
    });
    const toggle = page.locator('[data-hotbar-page-toggle]');
    await toggle.click(); await toggle.click();
    await page.locator('[data-hotbar-item="teleporter"]').click();
    const map = page.locator('.magic-map');
    const prompt = map.getByRole('alertdialog');
    await expect(map).toContainText('Pick any spot');
    const start = await where();
    // A quarter in from the region's top left, so the tile is the one tapped and not the middle.
    const box = (await map.locator('[data-region="1,0"]').boundingBox())!;
    const tap = () => page.mouse.click(box.x + box.width / 4, box.y + box.height / 4);
    await tap();
    await expect(prompt).toContainText('Teleport to');
    await page.screenshot({ path: info.outputPath('confirm.png') });
    await prompt.getByRole('button', { name: 'Cancel' }).click();
    await expect(prompt).toBeHidden();
    expect((await where()).key).toBe(start.key);
    // A spot low on the map moves the question to the top, clear of the marker.
    const low = (await map.locator('[data-region="0,3"]').boundingBox())!;
    await page.mouse.click(low.x + low.width / 2, low.y + low.height / 2);
    const asked = (await prompt.boundingBox())!, marker = (await map.locator('.atlas-teleport-marker').boundingBox())!;
    expect(asked.y + asked.height < marker.y || asked.y > marker.y + marker.height).toBe(true);
    await prompt.getByRole('button', { name: 'Cancel' }).click();
    await tap();
    const [, x, y] = (await prompt.textContent())!.match(/X\s(\d+), Y\s(\d+)/)!.map(Number);
    expect(Math.abs(x! - 40) + Math.abs(y! - 40)).toBeLessThan(30);
    await prompt.getByRole('button', { name: 'Teleport' }).click();
    await expect(map).toBeHidden();
    await expect.poll(where).toEqual({ key: '1,0', x, y, left: 1 });
    await page.waitForTimeout(3_000);
    await page.screenshot({ path: info.outputPath('arrived.png') });
    expect(errors).toEqual([]);
  });
}
