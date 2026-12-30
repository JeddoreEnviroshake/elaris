import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState, BuildingState } from '../../src/simulation/state';
import type { BuildModeController } from '../../src/scenes/buildMode';
import type { BuildMenu } from '../../src/ui/buildMenu';

type Debug = { __game: { scene: { getScene(key: string): {
  state: GameState;
  openBuildingItemMenu(building: BuildingState, x: number, y: number): void;
  buildMode: { getSelectionPresentationState(): unknown };
} } } };

/** Where ceiling panels are drawn right now. Every panel of a kind shares one instanced mesh. */
const drawnCeilings = (page: Page): Promise<Array<{ x: number; y: number; z: number }>> => page.evaluate(() => {
  const { constructionArt } = (globalThis as unknown as { __renderer3d: { constructionArt: { root: { children: Array<{ name: string; visible: boolean; count: number; instanceMatrix: { array: ArrayLike<number> } }> } } } }).__renderer3d;
  const round = (value: number): number => Math.round(value * 1000) / 1000;
  return constructionArt.root.children.filter(mesh => mesh.visible && mesh.name.includes('-ceiling')).flatMap(({ count, instanceMatrix: { array } }) =>
    Array.from({ length: count }, (_, i) => ({ x: round(array[i * 16 + 12]!), y: round(array[i * 16 + 13]!), z: round(array[i * 16 + 14]!) })))
    .sort((a, b) => a.x - b.x || a.z - b.z);
});

for (const viewport of [{ width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  test(`Build Mode places walls and ceilings on two-block doors at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openApp(page, '', 60_000);
    await waitForDebugHandles(page);
    const result = await page.evaluate(() => {
      const scene = (globalThis as unknown as { __game: { scene: { getScene(key: string): { state: GameState; buildMode: BuildModeController } } } }).__game.scene.getScene('world');
      const { state, buildMode } = scene;
      state.player.x = 40.5 * 16; state.player.y = 41.5 * 16;
      state.resourceNodes = []; state.buildings = []; state.inventory.wood = 30;
      state.unlockedItemIds.push('wood-door', 'wood-wall', 'wood-ceiling');
      buildMode.startPlacing('wood-door');
      buildMode.moveGhostToWorld(40 * 16, 40.5 * 16);
      const door = buildMode.confirm(false);
      buildMode.startPlacing('wood-ceiling');
      buildMode.moveGhostToWorld(40.5 * 16, 40.5 * 16);
      buildMode.confirm(false); // Set start
      const ceiling = buildMode.confirm(false);
      buildMode.startPlacing('wood-wall');
      buildMode.moveGhostToWorld(40 * 16, 40.5 * 16);
      const preview = buildMode.getPresentationState();
      buildMode.confirm(false); // Set start
      const wall = buildMode.confirm(false);
      return { door, ceiling, wall, preview };
    });
    expect(result).toMatchObject({ door: true, ceiling: true, wall: true, preview: { wallLevel: 2, valid: true } });
    await expect.poll(() => page.evaluate(async () => {
      const path = '/node_modules/three/build/three.module.js';
      const THREE = await import(path);
      const debug = globalThis as unknown as { __game: { scene: { getScene(key: string): { state: GameState } } }; __renderer3d: { entityVisuals: Map<string, { root: unknown }> } };
      const buildings = debug.__game.scene.getScene('world').state.buildings;
      const door = buildings.find(b => b.definitionId === 'wood-door')!;
      const root = debug.__renderer3d.entityVisuals.get(`building:${door.id}`)?.root;
      return { height: root ? Math.round(new THREE.Box3().setFromObject(root).max.y * 1e5) / 1e5 : 0,
        wall: buildings.find(b => b.definitionId === 'wood-wall')?.wallLevel,
        ceiling: buildings.find(b => b.definitionId === 'wood-ceiling')?.ceilingLevel };
    })).toEqual({ height: 2.2, wall: 2, ceiling: 2 });
  });
  test(`Build Mode spans ceilings above stacked walls at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openApp(page, '', 60_000);
    await waitForDebugHandles(page);
    await page.evaluate(() => {
      const scene = (globalThis as unknown as { __game: { scene: { getScene(key: string): { state: GameState } } } }).__game.scene.getScene('world');
      scene.state.player.x = 40.5 * 16; scene.state.player.y = 41.5 * 16;
      scene.state.resourceNodes = []; scene.state.inventory.wood = 30;
      scene.state.unlockedItemIds.push('wood-wall', 'wood-ceiling');
      scene.state.buildings = [0, 1].map(wallLevel => ({ id: `ceiling-support-${wallLevel}`, definitionId: 'wood-wall', tileX: 40, tileY: 40, boundaryEdge: 'west', wallLevel }));
    });
    await page.keyboard.press('b');
    await page.getByRole('button', { name: 'Enter Build Mode', exact: true }).click();
    await page.evaluate(() => {
      const scene = (globalThis as unknown as { __game: { scene: { getScene(key: string): { buildMenu: BuildMenu; buildMode: BuildModeController } } } }).__game.scene.getScene('world');
      scene.buildMenu.beginPlacement('wood-ceiling');
      scene.buildMode.moveGhostToWorld(40.5 * 16, 40.5 * 16);
    });
    await expect(page.getByRole('button', { name: 'Set start', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Set start', exact: true }).click();
    await page.evaluate(() => {
      (globalThis as unknown as { __game: { scene: { getScene(key: string): { buildMode: BuildModeController } } } }).__game.scene.getScene('world').buildMode.moveGhostToWorld(41.5 * 16, 40.5 * 16);
    });
    await page.getByRole('button', { name: 'Build 2', exact: true }).click();
    await expect.poll(() => page.evaluate(() => {
      const debug = globalThis as unknown as { __game: { scene: { getScene(key: string): { state: GameState } } } };
      return debug.__game.scene.getScene('world').state.buildings.filter(b => b.definitionId === 'wood-ceiling').map(b => b.ceilingLevel);
    })).toEqual([2, 2]);
    await expect.poll(() => drawnCeilings(page)).toEqual([{ x: 40.5, y: 2.2, z: 40.5 }, { x: 41.5, y: 2.2, z: 40.5 }]);
    await page.screenshot({ path: `output/build-ceilings-${viewport.width}.png` });
    await page.getByRole('button', { name: 'Exit Build Mode', exact: true }).click();
    // Both panels are within reach of the player, so the overhead view opens them.
    await expect.poll(() => drawnCeilings(page)).toEqual([]);
    await page.evaluate(() => {
      const scene = (globalThis as unknown as { __game: { scene: { getScene(key: string): { firstPersonHud: { view: { setRequested(mode: string): void } } } } } }).__game.scene.getScene('world');
      scene.firstPersonHud.view.setRequested('first-person');
    });
    await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
    await expect.poll(async () => (await drawnCeilings(page)).length).toBe(2);
  });
  test(`Build Mode stacks walls with raised previews at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(viewport);
    await openApp(page, '', 60_000);
    await waitForDebugHandles(page);
    const result = await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts';
      const { firstPersonView } = await import(path);
      firstPersonView.setRequested('overhead');
      const debug = globalThis as unknown as { __game: { scene: { getScene(key: string): { state: GameState; buildMode: BuildModeController } } } };
      const { state, buildMode } = debug.__game.scene.getScene('world');
      state.player.x = 40 * 16; state.player.y = 41 * 16;
      state.resourceNodes = []; state.buildings = []; state.inventory.wood = 20;
      state.unlockedItemIds.push('wood-wall');
      buildMode.startPlacing('wood-wall');
      buildMode.moveGhostToWorld(40.5 * 16, 40 * 16);
      const placed = Array.from({ length: 3 }, () => { buildMode.confirm(false); return buildMode.confirm(false); });
      return { placed, levels: state.buildings.map(block => block.wallLevel), preview: buildMode.getPresentationState() };
    });
    expect(result.placed).toEqual([true, true, true]);
    expect(result.levels).toEqual([0, 1, 2]);
    expect(result.preview).toMatchObject({ wallLevel: 3, valid: true });
    await expect.poll(() => page.evaluate(() => {
      const renderer = (globalThis as unknown as { __renderer3d: { placementRoot: { children: Array<{ position: { y: number } }> }; entityVisuals: Map<string, { root: { position: { y: number } } }> } }).__renderer3d;
      return { ghost: renderer.placementRoot.children[0]?.position.y,
        blocks: [...renderer.entityVisuals.entries()].filter(([key]) => key.startsWith('building:')).map(([, visual]) => visual.root.position.y).sort() };
    })).toEqual({ ghost: 3.3000000000000003, blocks: [0, 1.1, 2.2] });
  });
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
    // Dragging on the world captured the mouse, so there is no cursor to click Exit with; Q leaves.
    expect(await page.evaluate(() => document.pointerLockElement !== null)).toBe(true);
    await page.keyboard.press('q');
    await expect(page.getByRole('button', { name: 'Exit Build Mode', exact: true })).toBeHidden();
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
