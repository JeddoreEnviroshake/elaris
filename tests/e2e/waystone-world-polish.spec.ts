import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { openApp, waitForDebugHandles } from './app';

if (process.platform === 'win32') test.use({ launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } });

for (const mobile of [false, true]) test.describe(mobile ? 'phone waystone' : 'desktop waystone', () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 760 },
    hasTouch: mobile, isMobile: mobile });
  test('explains travel, opens the network, and survives the fall with one filter', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.stack ?? error.message));
    await openApp(page, '', 60_000); await waitForDebugHandles(page);
    await page.evaluate(() => {
      const d = globalThis as any, scene = d.__game.scene.getScene('world');
      scene.state.player.x = 114.5 * 16; scene.state.player.y = 80 * 16;
      scene.state.wildCreatures = []; scene.snapRenderPoseToState();
      d.__renderer3d.setCameraOrientation({ yawDegrees: 0, pitchDegrees: 52 });
    });
    const prompt = page.locator('[data-waystone-prompt]');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('No routes unlocked yet');
    const directory = resolve('tmp/waystone', mobile ? 'phone' : 'desktop');
    mkdirSync(directory, { recursive: true });
    await expect.poll(() => page.evaluate(() => {
      const r = (globalThis as any).__renderer3d;
      return r.worldRoot.children.filter((c: any) => c.name.startsWith('town.air-purifier.')).length;
    })).toBe(1);
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.camera.position.x)).toBeGreaterThan(110);
    await page.screenshot({ path: resolve(directory, 'monument.png') });
    await prompt.getByRole('button', { name: 'Choose destination' }).click();
    const network = page.getByLabel('Waystone network', { exact: true });
    await expect(network).toBeInViewport();
    await expect(network).toContainText('No destinations unlocked yet');
    await page.screenshot({ path: resolve(directory, 'travel-help.png') });
    await network.getByRole('button', { name: 'Return to world' }).click();
    await page.evaluate(async () => {
      const d = globalThis as any, scene = d.__game.scene.getScene('world');
      const path = '/src/content/regions.ts', { REGIONAL_IDENTITIES } = await import(path);
      const region = REGIONAL_IDENTITIES.find((r: any) => r.areaKey === '1,0');
      scene.state.regionalProgress.discoveredLandmarkIds.push(region.landmark.id);
      scene.state.regionalProgress.contractCompletionCounts[region.contract.id] = 3;
    });
    await expect(prompt).toContainText('1 destination available');
    await prompt.getByRole('button', { name: 'Choose destination' }).click();
    await network.getByRole('button', { name: 'Use waystone to travel to Verdant Reach' }).click();
    await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.currentArea.key)).toBe('1,0');
    await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);
    await page.evaluate(() => { (globalThis as any).__game.scene.getScene('world').state.player.level = 8; });
    await prompt.getByRole('button', { name: 'Choose destination' }).click();
    await network.getByRole('button', { name: 'Use waystone to travel to Elaris' }).click();
    await page.waitForFunction(() => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      return scene.state.currentArea.key === '0,0' && !scene.transitioningArea;
    });
    expect(await page.evaluate(() => {
      const player = (globalThis as any).__game.scene.getScene('world').state.player;
      return [Math.floor(player.x / 16), Math.floor(player.y / 16)];
    })).toEqual([114, 77]);
    await expect.poll(() => page.evaluate(() => {
      const r = (globalThis as any).__renderer3d;
      return r.areaKey === '0,0' && !!r.worldRoot.getObjectByName('waystone.monument')
        && r.worldRoot.children.filter((c: any) => c.name.startsWith('town.air-purifier.')).length === 1;
    })).toBe(true);
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts', { firstPersonView } = await import(path);
      firstPersonView.setRequested('first-person');
      firstPersonView.look.yawDegrees = 0; firstPersonView.look.pitchDegrees = -8;
    });
    await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
    await page.screenshot({ path: resolve(directory, 'first-person-ruins.png') });
    expect(errors).toEqual([]);
  });
});
