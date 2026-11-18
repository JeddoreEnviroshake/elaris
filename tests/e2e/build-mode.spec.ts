import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState, BuildingState } from '../../src/simulation/state';
import type { BuildModeController } from '../../src/scenes/buildMode';
import type { BuildMenu } from '../../src/ui/buildMenu';

type Debug = { __game: { scene: { getScene(key: string): {
  state: GameState;
  openBuildingItemMenu(building: BuildingState, x: number, y: number): void;
  buildMode: { getSelectionPresentationState(): unknown };
} } } };

for (const viewport of [{ width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  test(`Build Mode keeps first-person aiming and walking at ${viewport.width}px`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openApp(page, '', 60_000);
    await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts';
      const { firstPersonView } = await import(path);
      firstPersonView.setRequested('first-person');
    });
    await page.keyboard.press('b');
    await page.getByRole('button', { name: 'Enter Build Mode', exact: true }).click();
    await page.evaluate(async () => {
      const scene = (globalThis as unknown as { __game: { scene: { getScene(key: string): {
        buildMenu: BuildMenu; state: GameState;
      } } } }).__game.scene.getScene('world');
      if (!scene.state.unlockedItemIds.includes('thatch-floor')) scene.state.unlockedItemIds.push('thatch-floor');
      scene.state.inventory.fiber = 100;
      scene.buildMenu.beginPlacement('thatch-floor');
      const path = '/src/three/firstPersonView.ts';
      const { firstPersonView } = await import(path);
      firstPersonView.look.yawDegrees = 0;
      firstPersonView.look.pitchDegrees = -30;
    });
    const snapshot = () => page.evaluate(() => {
      const debug = globalThis as unknown as {
        __renderer3d: { firstPersonFrame: boolean; firstPersonCamera: { rotation: { y: number } } };
        __game: { scene: { getScene(key: string): { state: GameState; buildMode: BuildModeController } } };
      };
      const scene = debug.__game.scene.getScene('world');
      return { firstPerson: debug.__renderer3d.firstPersonFrame, yaw: debug.__renderer3d.firstPersonCamera.rotation.y,
        player: { x: scene.state.player.x, y: scene.state.player.y }, preview: scene.buildMode.getPresentationState(),
        selected: scene.buildMode.deleteTarget?.id ?? null };
    });
    await expect.poll(async () => (await snapshot()).firstPerson).toBe(true);
    await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
    const before = await snapshot();
    await page.keyboard.press('r');
    await expect.poll(async () => (await snapshot()).preview?.rotated).toBe(true);
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts';
      const { firstPersonView } = await import(path);
      firstPersonView.look.yawDegrees = -90;
    });
    await expect.poll(async () => (await snapshot()).preview?.tileX).not.toBe(before.preview?.tileX);
    await page.keyboard.down('s');
    await expect.poll(async () => (await snapshot()).player).not.toEqual(before.player);
    await page.keyboard.up('s');
    const canvas = page.locator('#elaris-three-canvas');
    const box = (await canvas.boundingBox())!;
    const yaw = (await snapshot()).yaw;
    await page.mouse.move(box.x + box.width * .55, box.y + box.height * .35);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .75, box.y + box.height * .35, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => (await snapshot()).yaw).not.toBe(yaw);
    await page.screenshot({ path: testInfo.outputPath(`first-person-build-${viewport.width}.png`) });
    await page.evaluate(() => {
      const scene = (globalThis as unknown as { __game: { scene: { getScene(key: string): {
        state: GameState; buildMode: BuildModeController;
      } } } }).__game.scene.getScene('world');
      const preview = scene.buildMode.getPresentationState()!;
      scene.state.buildings.push({ id: 'crosshair-floor', definitionId: 'thatch-floor', tileX: preview.tileX, tileY: preview.tileY });
      scene.buildMode.startDeleting();
    });
    await expect.poll(async () => (await snapshot()).selected).toBe('crosshair-floor');
    await page.getByRole('button', { name: 'Exit Build Mode', exact: true }).click();
    await expect.poll(async () => (await snapshot()).firstPerson).toBe(true);
    await expect(page.locator('[aria-label="Hotbar"]')).toBeVisible();
  });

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
