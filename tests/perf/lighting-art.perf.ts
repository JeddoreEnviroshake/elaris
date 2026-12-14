import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('first-person daylight over the lake and town', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(msg.text())) errors.push(msg.text());
  });
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  for (const [name, progress, yaw, town, quality] of [
    ['dawn', .015, -55, false, false],
    ['noon', .5, 0, false, false],
    ['dusk', .955, 55, false, false],
    ['town', .955, 0, true, false],
    ['golden', .84, 43, false, true],
  ] as const) {
    const stats = await page.evaluate(async ({ progress, yaw, town, quality }) => {
      const path = '/src/three/firstPersonView.ts';
      const settings = '/src/three/graphicsSettings.ts';
      const { firstPersonView: view } = await import(path);
      (await import(settings)).graphicsSettings.set(quality ? 'quality' : 'performance');
      const world = (globalThis as any).__game.scene.getScene('world');
      const state = world.state;
      if (state.onboarding.firstThreat) state.onboarding.firstThreat.mode = 'ordinary';
      state.tick = Math.floor(state.gameBalance.raid.safePhaseSeconds * 60 * progress);
      const x = town ? 85.5 : 24.5, z = town ? 84.5 : 43.5;
      Object.assign(state.player, { x: x * 16, y: z * 16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      view.setRequested('first-person');
      view.setThirdPerson(false);
      const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
      await frame();
      view.look.yawDegrees = yaw;
      view.look.pitchDegrees = town ? 6 : 1;
      for (let i = 0; i < 50; i++) await frame();
      const times = [];
      let last = await frame();
      for (let i = 0; i < 60; i++) {
        const next = await frame();
        times.push(next - last);
        last = next;
      }
      times.sort((a,b) => a-b);
      const { drawCalls, triangles, graphicsMode } = (globalThis as any).__renderer3d.getSnapshot();
      return { drawCalls, triangles, graphicsMode, median: times[30], p95: times[56],
        onSpot: state.player.x === x * 16 && state.player.y === z * 16 };
    }, { progress, yaw, town, quality });
    console.log(info.project.name, name, JSON.stringify(stats));
    expect(stats.onSpot).toBe(true);
    expect(stats.graphicsMode).toBe(quality ? 'quality' : 'performance');
    expect(stats.drawCalls).toBeGreaterThan(0);
    await page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  }
  expect(errors).toEqual([]);
});
