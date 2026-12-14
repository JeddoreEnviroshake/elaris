import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('rowing leaves a wake which fades at rest', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(message.text())) errors.push(message.text());
  });
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const { terrainAt } = await import('/src/simulation/landscape.ts' as string);
    const world = (globalThis as any).__game.scene.getScene('world');
    const { state } = world;
    const water = (x: number, y: number) => terrainAt(state.seed,state.currentArea,x,y).endsWith('-water');
    for (let y=15; y<155; y++) for (let x=5; x<155; x++) {
      if (!Array.from({length:14},(_,i)=>y+3-i).every(z=>water(x,z)&&water(x-1,z)&&water(x+1,z))) continue;
      state.rowboatOwned = true;
      Object.assign(state.player,{ x:(x+.5)*16, y:(y+.5)*16, traversalMode:'boat' });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      view.setRequested('overhead');
      return;
    }
    throw new Error('No continuous water route');
  });
  await page.waitForTimeout(800);
  const speed = () => page.evaluate(async () => {
    const { surfaceMotion } = await import('/src/three/surfaceMotion.ts' as string);
    const velocity = surfaceMotion.wake.value;
    return Math.hypot(velocity.z, velocity.w);
  });
  expect(await speed()).toBe(0);
  await page.keyboard.down('w');
  try {
    await page.waitForTimeout(650);
    expect(await speed()).toBeGreaterThan(.5);
    await page.screenshot({ path:info.outputPath('rowing.png'), scale:'css' });
  } finally { await page.keyboard.up('w'); }
  await expect.poll(speed).toBeLessThan(.1);
  await page.screenshot({ path:info.outputPath('resting.png'), scale:'css' });
  expect(errors).toEqual([]);
});
