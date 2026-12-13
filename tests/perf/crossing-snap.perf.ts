import { test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Screenshots a walking crossing from (almost) the same spot on both sides of
 * the border, overhead and first person, so anything that changes at the
 * swap is visible side by side. Images land in tmp/perf/results.
 * `CROSSING=x,y>x,y` picks the crossing (default Verdant Reach → Elaris).
 */

const TILE = 16;

async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = globalThis as any; const scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
}

async function view(page: Page, firstPerson: boolean, yaw: number): Promise<void> {
  await page.evaluate(async ({ firstPerson, yaw }) => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.setRequested(firstPerson ? 'first-person' : 'overhead');
    if (firstPerson) { firstPersonView.look.yawDegrees = yaw; firstPersonView.look.pitchDegrees = -6; }
  }, { firstPerson, yaw });
  await page.waitForTimeout(1_200);
}

test('crossing snap screenshots', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  test.setTimeout(180_000);
  const [from, to] = (process.env.CROSSING ?? '1,0>0,0').split('>').map((key) => key.split(',').map(Number) as [number, number]);
  const dx = to![0] - from![0], dy = to![1] - from![1];
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  // 1.5 tiles from the border on the road row/column, facing across it.
  const near = 1.5 * TILE, far = 160 * TILE - 1.5 * TILE, mid = 80 * TILE + TILE / 2;
  const start = { x: dx === -1 ? near : dx === 1 ? far : mid, y: dy === -1 ? near : dy === 1 ? far : mid };
  await page.evaluate(async ({ from, start }) => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, from![0], from![1]);
    scene.state.player.x = start.x; scene.state.player.y = start.y;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, { from, start });
  await settle(page);
  // Facing yaw: 0 looks north (−z); 90 east.
  const yaw = dx === 1 ? 90 : dx === -1 ? -90 : dy === 1 ? 180 : 0;
  await page.waitForFunction(() => (globalThis as any).__renderer3d.getSnapshot().spareReady, undefined, { timeout: 30_000 });
  for (const firstPerson of [false, true]) {
    await view(page, firstPerson, yaw);
    await page.screenshot({ path: testInfo.outputPath(`${firstPerson ? 'fp' : 'overhead'}-1-before.png`) });
    // Step across: the simulation moves the player 1.5 tiles to just inside the neighbour.
    await page.evaluate(async ({ dx, dy }) => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      const { enterAdjacentArea } = await import('/src/simulation/areas.ts' as string);
      enterAdjacentArea(scene.state, dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up');
      scene.snapRenderPoseToState();
      scene.continueAcrossBorder();
    }, { dx, dy });
    await page.waitForTimeout(1_500);
    await page.screenshot({ path: testInfo.outputPath(`${firstPerson ? 'fp' : 'overhead'}-2-after.png`) });
    // And back, for the next view.
    await page.evaluate(async ({ dx, dy, start }) => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      const { enterAdjacentArea } = await import('/src/simulation/areas.ts' as string);
      enterAdjacentArea(scene.state, dx === 1 ? 'left' : dx === -1 ? 'right' : dy === 1 ? 'up' : 'down');
      scene.state.player.x = start.x; scene.state.player.y = start.y;
      scene.snapRenderPoseToState();
      scene.continueAcrossBorder();
    }, { dx, dy, start });
    await page.waitForTimeout(1_500);
  }
});
