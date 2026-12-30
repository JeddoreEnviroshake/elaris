import { test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Open-world Phase 1 check: screenshots standing near area borders, overhead
 * and first person, so neighbour scenery can be inspected by eye. Run with
 * `npx playwright test -c tests/perf/playwright.perf.config.ts border-screenshots --project=desktop`.
 * Images land in tmp/perf/results.
 */

const TILE = 16;
const SPOTS = [
  { label: 'meadow-west-edge-into-elaris', area: { x: 1, y: 0 }, tile: { x: 4, y: 80 }, yaw: 90 },
  { label: 'elaris-north-edge', area: { x: 0, y: 0 }, tile: { x: 80, y: 4 }, yaw: 0 },
  { label: 'forest-corner', area: { x: 2, y: 0 }, tile: { x: 4, y: 4 }, yaw: 45 },
] as const;

async function go(page: Page, spot: typeof SPOTS[number]): Promise<void> {
  await page.evaluate(async ({ area, px, py }) => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, area.x, area.y);
    scene.state.player.x = px; scene.state.player.y = py;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, { area: spot.area, px: spot.tile.x * TILE + TILE / 2, py: spot.tile.y * TILE + TILE / 2 });
  await page.waitForFunction(() => {
    const g = globalThis as any; const scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_500);
}

async function view(page: Page, firstPerson: boolean, yaw: number): Promise<void> {
  await page.evaluate(async ({ firstPerson, yaw }) => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.setRequested(firstPerson ? 'first-person' : 'overhead');
    if (firstPerson) { firstPersonView.look.yawDegrees = yaw; firstPersonView.look.pitchDegrees = -4; }
  }, { firstPerson, yaw });
  await page.waitForTimeout(1_200);
}

test('border screenshots', async ({ page }, testInfo) => {
  await openApp(page, ['render=3d', process.env.PERF_QUERY].filter(Boolean).join('&'));
  await waitForDebugHandles(page);
  const suffix = process.env.PERF_LABEL ? `-${process.env.PERF_LABEL}` : '';
  for (const spot of SPOTS) {
    await go(page, spot);
    await view(page, false, spot.yaw);
    await page.screenshot({ path: testInfo.outputPath(`${spot.label}-overhead${suffix}.png`) });
    await view(page, true, spot.yaw);
    await page.screenshot({ path: testInfo.outputPath(`${spot.label}-first-person${suffix}.png`) });
    await view(page, false, spot.yaw);
  }
});
