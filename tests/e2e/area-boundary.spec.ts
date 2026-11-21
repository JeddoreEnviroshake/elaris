import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';

if (process.platform === 'win32') test.use({ launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } });

for (const mobile of [false, true]) test.describe(mobile ? 'phone area boundary' : 'desktop area boundary', () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 1 });
  test('continues ground and roads with a destination cue in both camera views', async ({ page }, testInfo) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Shader Error|VALIDATE_STATUS/.test(message.text())) errors.push(message.text()); });
    try { await openApp(page, '', 60_000); }
    catch (error) { throw new Error(`${String(error)}\nBrowser errors: ${errors.join('\n')}`); }
    await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const path = '/src/simulation/areas.ts';
      const { enterWorldArea } = await import(path);
      const debug = globalThis as any, scene = debug.__game.scene.getScene('world');
      enterWorldArea(scene.state, 0, 0);
      scene.state.player.x = 155 * 16; scene.state.player.y = 85 * 16;
      scene.snapRenderPoseToState();
      debug.__renderer3d.setCameraOrientation({ yawDegrees: -90, pitchDegrees: 52 });
    });
    await expect(page.locator('[data-area-approach]')).toHaveText('East: Verdant Reach ahead');
    await page.evaluate(async () => { await (globalThis as any).__renderer3d.prepare(); });
    await expect.poll(() => page.evaluate(() => {
      const root = (globalThis as any).__renderer3d.worldRoot.getObjectByName('landscape.area-continuation');
      const east = root?.getObjectByName('continuation.1,0');
      // Neighbour strips only; the current area's border skirts sit beside them.
      const neighbors = root?.children.filter((child: { name: string }) => child.name.startsWith('continuation.')).length;
      return { neighbors, road: !!east?.getObjectByName('continuation.road') };
    })).toEqual({ neighbors: 8, road: true });
    await page.screenshot({ path: testInfo.outputPath('road-overhead.png') });
    await page.evaluate(() => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      const view = scene.firstPersonHud.view;
      view.setRequested('first-person');
      scene.firstPersonLookPrimed = true;
      view.look.yawDegrees = -90; view.look.pitchDegrees = -12;
    });
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.firstPersonFrame)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath('road-first-person.png') });
    // No road dependency: the cue follows an ordinary stretch of border too.
    await page.evaluate(() => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      scene.state.player.y = 40 * 16; scene.snapRenderPoseToState();
    });
    await expect(page.locator('[data-area-approach]')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('off-road-first-person.png') });
    await page.evaluate(() => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      scene.state.player.x = 80 * 16; scene.snapRenderPoseToState();
    });
    await expect(page.locator('[data-area-approach]')).toBeHidden();
    expect(errors).toEqual([]);
  });
});
