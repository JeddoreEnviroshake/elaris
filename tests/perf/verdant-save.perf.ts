import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Write a saved world standing at Orin's Farm for scripts/verdant-cold-start.mjs.
test('save a world in Verdant Reach', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    enterWorldArea(scene.state, 1, 0); scene.state.player.level = 5;
    if (scene.state.currentArea.verdantMill) scene.state.regionalProgress.windmill = 'repaired';
    Object.assign(scene.state.player, { x: 60 * 16, y: 85 * 16 });
    scene.gridMovement.lastSafe = null; scene.snapRenderPoseToState(); scene.beginAreaTransition();
  });
  await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);
  await page.waitForTimeout(2000);
  await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').systemControls.saveNow());
  await page.waitForTimeout(3000);
  mkdirSync('tmp/verdant-route/v7-cold', { recursive: true });
  const state = await page.context().storageState({ indexedDB: true });
  writeFileSync('tmp/verdant-route/v7-cold/save.json', JSON.stringify(state));
});
