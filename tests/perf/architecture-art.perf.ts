import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('street-level views of Elaris services', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(msg.text())) errors.push(msg.text());
  });
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  for (const [name, x, z, yaw] of [
    ['forge', 74.5, 84.5, -13], ['magic', 85.5, 84.5, 0],
    ['church', 65.5, 84.5, 0], ['market', 80.5, 81.5, 180],
    ['armoury', 95.5, 84.5, 0], ['tavern', 91.5, 81.5, 180],
  ] as const) {
    const result = await page.evaluate(async ({ x, z, yaw }) => {
      const path = '/src/three/firstPersonView.ts';
      const { firstPersonView: view } = await import(path);
      const world = (globalThis as any).__game.scene.getScene('world');
      view.setRequested('first-person');
      view.setThirdPerson(false);
      Object.assign(world.state.player, { x: x * 16, y: z * 16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
      await frame();
      view.look.yawDegrees = yaw;
      view.look.pitchDegrees = 9;
      for (let i = 0; i < 60; i++) await frame();
      const samples = [];
      let last = await frame();
      for (let i = 0; i < 60; i++) {
        const next = await frame();
        samples.push(next - last);
        last = next;
      }
      samples.sort((a,b) => a-b);
      const { drawCalls, triangles } = (globalThis as any).__renderer3d.getSnapshot();
      return { drawCalls, triangles, median: samples[30], p95: samples[56],
        tile: [world.state.player.x / 16, world.state.player.y / 16] };
    }, { x, z, yaw });
    console.log(info.project.name, name, JSON.stringify(result));
    expect(result.drawCalls).toBeGreaterThan(0);
    expect(result.median).toBeGreaterThan(0);
    expect(result.tile).toEqual([x, z]);
    await page.screenshot({ path: info.outputPath(name + '.png'), scale: 'css' });
  }
  expect(errors).toEqual([]);
});
