import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../../src/simulation/state';
import { openApp, reloadApp, waitForDebugHandles } from './app';

if (process.platform === 'win32') test.use({ launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } });

// The same seed, save and camera are used for both sides of the art review.
for (const mobile of [false, true]) test.describe(mobile ? 'phone slice' : 'desktop slice', () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });

  test('woodland slice loads, travels and retains an existing save', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Shader Error|\[3d\] Unable/.test(message.text())) errors.push(message.text()); });
    await openApp(page); await waitForDebugHandles(page);
    const fixture = createInitialState(42);
    fixture.inventory.wood = 17;
    fixture.inventory.fiber = 23;
    fixture.ownedCreatures.push({ id: 'slice-tuftle', speciesId: 'tuftle', name: 'Moss', role: 'follow',
      assignment: null, worksiteId: null, nextWorkTick: 0, bondXp: 11, selectedBattleAbilityId: 'tuftle-guard' });
    await page.evaluate(async fixture => {
      const debug = globalThis as any;
      Object.assign(debug.__game.scene.getScene('world').state, fixture);
      await debug.__controller.saveCritical();
      await debug.__controller.flushAndRelease();
    }, fixture);
    await reloadApp(page); await waitForDebugHandles(page);
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.worldRoot
      .getObjectByName('town.weaponsmith')?.userData.entranceForgeReady)).toBe(true);
    const directory = resolve('tmp/woodland-slice', process.env.ELARIS_VISUAL_STAGE ?? 'after', mobile ? 'phone' : 'desktop');
    mkdirSync(directory, { recursive: true });
    const results: unknown[] = [];
    for (const view of [{ name: 'town', x: 80, z: 81 }, { name: 'forge', x: 76, z: 82 },
      { name: 'entrance', x: 61, z: 84 }, { name: 'grove', x: 48, z: 82 }]) {
      await page.evaluate(view => {
        const debug = globalThis as any, scene = debug.__game.scene.getScene('world');
        scene.state.player.x = view.x * 16; scene.state.player.y = view.z * 16;
        scene.snapRenderPoseToState();
        debug.__renderer3d.setCameraOrientation({ yawDegrees: -15, pitchDegrees: 52 });
      }, view);
      await page.waitForTimeout(1500);
      const sample = await page.evaluate(() => {
        const debug = globalThis as any;
        const snapshot = debug.__renderer3d.getSnapshot();
        return { drawCalls: snapshot.drawCalls, triangles: snapshot.triangles, cpu: snapshot.frameWork,
          frames: debug.__game.scene.getScene('world').getPerformanceSnapshot().frameTimes };
      });
      results.push({ name: view.name, ...sample });
      await page.screenshot({ path: resolve(directory, `${view.name}.png`) });
      expect(sample.drawCalls).toBeLessThan(600);
      expect(sample.triangles).toBeLessThan(650_000);
    }
    await page.getByRole('button', { name: 'First person', exact: true }).click();
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.firstPersonFrame)).toBe(true);
    for (const view of [{ name: 'gate-eye-level', x: 55, z: 85, yaw: -90, pitch: 8 },
      { name: 'forge-eye-level', x: 76, z: 83, yaw: 0, pitch: 10 },
      { name: 'grove-eye-level', x: 48, z: 83, yaw: 0, pitch: 8 }]) {
      await page.evaluate(async view => {
        const path = '/src/three/firstPersonView.ts';
        const { firstPersonView } = await import(path);
        const scene = (globalThis as any).__game.scene.getScene('world');
        scene.state.player.x = view.x * 16; scene.state.player.y = view.z * 16;
        scene.snapRenderPoseToState();
        firstPersonView.look.yawDegrees = view.yaw; firstPersonView.look.pitchDegrees = view.pitch;
      }, view);
      await page.waitForTimeout(800);
      await page.screenshot({ path: resolve(directory, `${view.name}.png`) });
    }
    await page.getByRole('button', { name: 'First person', exact: true }).click();
    // A close review of the live player and companion, using the game camera
    // and lighting. These render-only poses never enter the save.
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.firstPersonFrame)).toBe(false);
    await page.evaluate(() => {
      const debug = globalThis as any, r = debug.__renderer3d, oldCamera = r.camera.clone();
      const companion = r.followerRigs.get('slice-tuftle')?.root;
      const oldCompanion = companion ? { position: companion.position.clone(), rotation: companion.rotation.clone() } : null;
      const playerRotation = r.playerRoot.rotation.clone();
      const loopCallback = debug.__game.loop.callback;
      debug.__game.loop.stop();
      const player = r.playerRoot.position;
      r.camera.zoom = 4; r.camera.position.set(player.x + 2.5, 3, player.z + 5);
      r.camera.lookAt(player.x + .55, .9, player.z); r.camera.updateProjectionMatrix();
      r.playerRoot.rotation.y = 0;
      if (companion) { companion.position.set(player.x + 1.25, 0, player.z + .1); companion.rotation.y = Math.PI; }
      r.finish.render();
      debug.__restoreSliceReview = () => {
        r.camera.copy(oldCamera); r.playerRoot.rotation.copy(playerRotation);
        if (companion && oldCompanion) { companion.position.copy(oldCompanion.position); companion.rotation.copy(oldCompanion.rotation); }
        debug.__game.loop.start(loopCallback); delete debug.__restoreSliceReview;
      };
    });
    try { await page.screenshot({ path: resolve(directory, 'characters.png') }); }
    finally { await page.evaluate(() => (globalThis as any).__restoreSliceReview?.()); }
    // Exercise ordinary held movement after streaming several vegetation cells.
    await page.evaluate(() => {
      const debug = globalThis as any, scene = debug.__game.scene.getScene('world');
      scene.state.player.x = 43 * 16; scene.state.player.y = 85 * 16;
      scene.state.gameBalance.camera.yawTenths = 0; scene.snapRenderPoseToState();
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const debug = globalThis as any, scene = debug.__game.scene.getScene('world');
      debug.__renderer3d.frameWorkTimes = new debug.__renderer3d.frameWorkTimes.constructor(1000);
      scene.frameTimes = new scene.frameTimes.constructor(1000);
    });
    await page.keyboard.down('d');
    try { await page.waitForTimeout(4300); } finally { await page.keyboard.up('d'); }
    const travel = await page.evaluate(() => {
      const debug = globalThis as any, scene = debug.__game.scene.getScene('world');
      return { x: scene.state.player.x / 16, cpu: debug.__renderer3d.getSnapshot().frameWork,
        frames: scene.getPerformanceSnapshot().frameTimes };
    });
    results.push({ name: 'walking-grove-through-gate', ...travel });
    expect(travel.x).toBeGreaterThan(66);
    expect(travel.cpu.p95Ms).toBeLessThan(16.67);
    expect(travel.frames.p95Ms).toBeLessThan(33.5);
    await page.evaluate(async () => { await (globalThis as any).__controller.saveCritical(); });
    await reloadApp(page); await waitForDebugHandles(page);
    const saved = await page.evaluate(() => {
      const state = (globalThis as any).__game.scene.getScene('world').state;
      return { seed: state.seed, wood: state.inventory.wood, fiber: state.inventory.fiber,
        companion: state.ownedCreatures.find((c: any) => c.id === 'slice-tuftle') };
    });
    expect(saved).toMatchObject({ seed: 42, wood: 17, fiber: 23, companion: { name: 'Moss', bondXp: 11 } });
    writeFileSync(resolve(directory, 'performance.json'), JSON.stringify(results, null, 2));
    console.log(`${mobile ? 'phone' : 'desktop'} slice: ${JSON.stringify(results)}`);
    expect(errors).toEqual([]);
  });
});
