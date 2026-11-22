import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';

const player = (page: Page) => page.evaluate(() => ({ ...(globalThis as any).__game.scene.getScene('world').state.player }));
async function look(page: Page, mode: 'overhead' | 'first-person', yaw = 0, pitch = -12) {
  await page.evaluate(async ({ mode, yaw, pitch }) => {
    const path = '/src/three/firstPersonView.ts'; const view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.setRequested(mode);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch;
  }, { mode, yaw, pitch });
}
async function walk(page: Page, axis: 'x' | 'y', target: number) {
  const start = (await player(page))[axis] / 16, sign = Math.sign(target - start);
  const key = axis === 'x' ? sign < 0 ? 'a' : 'd' : sign < 0 ? 'w' : 's';
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ axis, target, sign }) => {
      const position = (globalThis as any).__game.scene.getScene('world').state.player[axis] / 16;
      return (target - position) * sign <= .05;
    }, { axis, target, sign }, { timeout: 15000, polling: 'raf' });
  } finally { await page.keyboard.up(key); }
}
async function action(page: Page, isMobile: boolean, label: string) {
  if (isMobile) await page.getByRole('button', { name: label, exact: true }).tap();
  else await page.keyboard.press('e', { delay: 80 });
}

test('Silverfall climb, aqueduct jump, lake overlook and saved two-way shortcut', async ({ page, isMobile }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const fixture = createInitialState(731); fixture.onboarding = createOpeningChapter(731, true);
  enterWorldArea(fixture, 0, -1); fixture.player.x = 62 * 16; fixture.player.y = 127 * 16;
  fixture.raiders = []; fixture.wildCreatures = []; fixture.gameBalance.outlands.sitesPerArea = 0;
  await page.evaluate(state => Object.assign((globalThis as any).__game.scene.getScene('world').state, state), fixture);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.areaKey === '0,-1' && !(globalThis as any).__renderer3d.areaPreparing);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await look(page, 'first-person');
  await expect(page.locator('[data-adventure-objective]')).toContainText('Silverfall Heights');
  await walk(page, 'y', 116); expect((await player(page)).elevation).toBe(2200);
  await walk(page, 'y', 110); await walk(page, 'x', 37); await walk(page, 'y', 90); expect((await player(page)).elevation).toBe(4400);
  await walk(page, 'y', 76); await walk(page, 'x', 46); await walk(page, 'y', 63); expect((await player(page)).elevation).toBe(6600);
  await walk(page, 'y', 52); await walk(page, 'x', 85.8);
  await look(page, 'overhead'); await page.screenshot({ path: info.outputPath('silverfall-aqueduct-overhead.png') });
  await look(page, 'first-person');
  if (isMobile) await page.getByRole('button', { name: 'Jump', exact: true }).tap(); else await page.keyboard.press('Space');
  await walk(page, 'x', 90); await expect.poll(async () => (await player(page)).elevation).toBe(6600);
  await walk(page, 'x', 119); await walk(page, 'y', 66);
  await action(page, isMobile, 'Read journal');
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.silverfall?.surveyed)).toBe(true);
  await look(page, 'first-person', 180, -15); await page.waitForTimeout(200);
  await page.screenshot({ path: info.outputPath('silverfall-lake-first-person.png') });
  await look(page, 'overhead'); await page.waitForTimeout(200);
  await page.screenshot({ path: info.outputPath('silverfall-overlook-overhead.png') });
  await look(page, 'first-person'); await walk(page, 'x', 124); await walk(page, 'y', 50);
  await action(page, isMobile, 'Open passage');
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.silverfall?.shortcutOpen)).toBe(true);
  await page.evaluate(async () => await (globalThis as any).__controller.flush());
  await reloadApp(page, 45000); await waitForDebugHandles(page);
  expect((await player(page)).elevation).toBe(6600);
  await action(page, isMobile, 'To trailhead');
  await expect.poll(async () => (await player(page)).y).toBe(137 * 16);
  expect((await player(page)).elevation ?? 0).toBe(0);
  await action(page, isMobile, 'To ruins');
  await expect.poll(async () => (await player(page)).elevation).toBe(6600);
  const scenery = await page.evaluate(() => {
    const root = (globalThis as any).__renderer3d.worldRoot;
    return ['silverfall.waterfall', 'silverfall.upper-stream', 'silverfall.journal'].map(name => !!root.getObjectByName(name));
  });
  expect(scenery).toEqual([true, true, true]); expect(errors).toEqual([]);
  await page.getByRole('button', { name: 'Open full-screen map', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The Lands of Elaris' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('silverfall-atlas.png') });
  await page.getByRole('button', { name: 'Close large map', exact: true }).click();
});

test('natural bluffs and continuous shoreline render in the landscape overview', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const fixture = createInitialState(731); fixture.onboarding = createOpeningChapter(731, true);
  enterWorldArea(fixture, 0, -1); fixture.player.x = 75 * 16; fixture.player.y = 92 * 16;
  fixture.raiders = []; fixture.wildCreatures = []; fixture.gameBalance.outlands.sitesPerArea = 0;
  await page.evaluate(state => Object.assign((globalThis as any).__game.scene.getScene('world').state, state), fixture);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.areaKey === '0,-1' && !(globalThis as any).__renderer3d.areaPreparing);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await expect(banner).toBeHidden();
  await look(page, 'overhead');
  await page.evaluate(() => {
    const renderer = (globalThis as any).__renderer3d, camera = renderer.camera;
    const aspect = window.innerWidth / window.innerHeight, height = aspect > 1 ? 84 : 120, width = height * aspect;
    camera.left = -width / 2; camera.right = width / 2; camera.top = height / 2; camera.bottom = -height / 2; camera.updateProjectionMatrix();
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('silverfall-natural-landscape.png') });
  const geometry = await page.evaluate(() => {
    const renderer = (globalThis as any).__renderer3d, root = renderer.worldRoot;
    const lake = root.getObjectByName('silverfall.lake-surface'), shore = root.getObjectByName('silverfall.sandy-shore');
    return { lake: lake?.geometry.getAttribute('position').count, shore: shore?.geometry.getAttribute('position').count,
      reeds: root.getObjectByName('silverfall.shore-reeds')?.count, triangles: renderer.getSnapshot().triangles };
  });
  expect(geometry.lake).toBeGreaterThan(1000); expect(geometry.shore).toBeGreaterThan(1000); expect(geometry.reeds).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
