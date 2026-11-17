import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState, BuildingState } from '../../src/simulation/state';

type Debug = { __game: { scene: { getScene(key: string): {
  state: GameState;
  openBuildingItemMenu(building: BuildingState, x: number, y: number): void;
  buildMode: { getSelectionPresentationState(): unknown };
} } } };

for (const viewport of [{ width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  test(`Build Mode gates selection and restores the HUD at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openApp(page, 'render=3d', 60_000);
    await waitForDebugHandles(page);
    const inspectFloor = () => page.evaluate(() => {
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
      let floor = scene.state.buildings.find(b => b.id === 'build-mode-floor');
      if (!floor) {
        floor = { id: 'build-mode-floor', definitionId: 'thatch-floor', tileX: 80, tileY: 81 };
        scene.state.buildings.push(floor);
      }
      scene.openBuildingItemMenu(floor, 190, 400);
    });
    await inspectFloor();
    await expect(page.getByRole('menu', { name: 'Thatch Floor menu' })).toBeHidden();
    await page.keyboard.press('b');
    await expect(page.getByRole('tab', { name: 'Build', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Enter Build Mode', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Exit Build Mode', exact: true })).toBeVisible();
    for (const selector of ['[data-world-journal]', '[data-gameplay-menu-button]', '[data-hud-status-stack]', '[aria-label="Hotbar"]']) {
      await expect(page.locator(selector)).toBeHidden();
    }
    await inspectFloor();
    await expect(page.getByRole('menu', { name: 'Thatch Floor menu' })).toBeVisible();
    await page.screenshot({ path: `output/build-mode-${viewport.width}.png` });
    await page.getByRole('button', { name: 'Exit Build Mode', exact: true }).click();
    await expect(page.getByRole('menu', { name: 'Thatch Floor menu' })).toBeHidden();
    await expect(page.locator('[data-world-journal]')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
    await expect(page.locator('[aria-label="Hotbar"]')).toBeVisible();
    expect(await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').buildMode.getSelectionPresentationState())).toBeNull();
    await inspectFloor();
    await expect(page.getByRole('menu', { name: 'Thatch Floor menu' })).toBeHidden();
  });
}
