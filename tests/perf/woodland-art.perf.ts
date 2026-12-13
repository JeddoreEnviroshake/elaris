import { test, expect } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('woodland art at the Elaris crossroads', async ({ page }, info) => {
  const folder = 'tmp/wood-' + (process.env.ART_RUN || 'current');
  const project = info.project.name;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'error' && /shader|WebGLProgram/i.test(msg.text())) errors.push(msg.text());
  });
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  for (const mode of ['performance', 'quality']) {
    await page.evaluate(async mode => {
      const settings = '/src/three/graphicsSettings.ts';
      (await import(/* @vite-ignore */ settings)).graphicsSettings.set(mode);
      const world = (globalThis as any).__game.scene.getScene('world');
      Object.assign(world.state.player, { x: 80.5 * 16, y: 80.5 * 16 });
      world.snapRenderPoseToState();
    }, mode);
    for (const third of [false, true]) {
      const stats = await page.evaluate(async third => {
        const path = '/src/three/firstPersonView.ts';
        const { firstPersonView: view } = await import(/* @vite-ignore */ path);
        view.setRequested('first-person');
        view.setThirdPerson(third);
        const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
        await frame(); await frame();
        view.look.yawDegrees = third ? 45 : -45;
        view.look.pitchDegrees = third ? -16 : -6;
        for (let i = 0; i < 24; i++) await frame();
        const times = [];
        const r = (globalThis as any).__renderer3d;
        // Quality refreshes sun shadows periodically. Record both frame types.
        let minCalls = Infinity, maxCalls = 0, minTriangles = Infinity, maxTriangles = 0;
        let last = await frame();
        for (let i = 0; i < 60; i++) {
          const next = await frame();
          times.push(next - last);
          const { drawCalls, triangles } = r.finish.stats;
          minCalls = Math.min(minCalls, drawCalls);
          maxCalls = Math.max(maxCalls, drawCalls);
          minTriangles = Math.min(minTriangles, triangles);
          maxTriangles = Math.max(maxTriangles, triangles);
          last = next;
        }
        times.sort((a, b) => a - b);
        const { graphicsMode, graphicsDevice, drawCalls, triangles, renderWidth, renderHeight } = r.getSnapshot();
        return { graphicsMode, graphicsDevice, drawCalls, triangles, renderWidth, renderHeight,
          shoreVisible: r.scene.getObjectByName('elaris.temple-shore')?.visible,
          minCalls, maxCalls, minTriangles, maxTriangles,
          ...r.renderer.info.memory, median: times[30], p95: times[56] };
      }, third);
      const id = project + '-' + mode + (third ? '-third' : '-first');
      console.log(id, JSON.stringify(stats));
      expect(stats.graphicsMode).toBe(mode);
      expect(stats.shoreVisible).toBe(false);
      expect(stats.minCalls).toBeGreaterThan(0);
      expect(errors).toEqual([]);
      await page.screenshot({ path: folder + '/' + id + '.png', scale: 'css' });
    }
  }
  // Review the tree line and road away from the buildings, including a short phone screen.
  if (project === 'phone-viewport') await page.setViewportSize({ width: 839, height: 412 });
  await page.evaluate(async () => {
    const settings = '/src/three/graphicsSettings.ts', path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ settings)).graphicsSettings.set('performance');
    const { firstPersonView: view } = await import(/* @vite-ignore */ path);
    const world = (globalThis as any).__game.scene.getScene('world');
    Object.assign(world.state.player, { x: 40.5 * 16, y: 85.5 * 16 });
    world.gridMovement.lastSafe = null;
    world.snapRenderPoseToState();
    view.setThirdPerson(false);
    view.look.yawDegrees = 65;
    view.look.pitchDegrees = 0;
  });
  await page.waitForTimeout(1500);
  console.log(project, 'grove', await page.evaluate(() => {
    const r = (globalThis as any).__renderer3d;
    const { drawCalls, triangles } = r.getSnapshot();
    const cover = r.scene.getObjectByName('grove.wind-swept-understory');
    return { drawCalls, triangles, cover: cover?.count };
  }));
  await page.screenshot({ path: folder + '/' + project + '-grove.png', scale: 'css' });
  // Look north across the water temple lake from the south bank.
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const { firstPersonView: view } = await import(/* @vite-ignore */ path);
    const world = (globalThis as any).__game.scene.getScene('world');
    Object.assign(world.state.player, { x: 24.5 * 16, y: 43.5 * 16 });
    world.gridMovement.lastSafe = null;
    world.snapRenderPoseToState();
    view.look.yawDegrees = 0;
    view.look.pitchDegrees = -9;
  });
  await page.waitForTimeout(1500);
  const lake = await page.evaluate(async () => {
    const r = (globalThis as any).__renderer3d;
    const { x, y } = (globalThis as any).__game.scene.getScene('world').state.player;
    const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    const times = [];
    let last = await frame();
    for (let i = 0; i < 60; i++) {
      const now = await frame();
      times.push(now - last);
      last = now;
    }
    times.sort((a,b) => a-b);
    const { drawCalls, triangles, graphicsMode } = r.getSnapshot();
    return { graphicsMode, tile: [Math.floor(x / 16), Math.floor(y / 16)], drawCalls, triangles,
      shoreVisible: r.scene.getObjectByName('elaris.temple-shore')?.visible,
      ...r.renderer.info.memory, median: times[30], p95: times[56] };
  });
  console.log(project + '-lake', JSON.stringify(lake));
  expect(lake.tile).toEqual([24, 43]);
  expect(lake.graphicsMode).toBe('performance');
  expect(lake.shoreVisible).toBe(true);
  expect(lake.drawCalls).toBeGreaterThan(0);
  await page.screenshot({ path: folder + '/' + project + '-lake.png', scale: 'css' });
  // Follow the western road in third person with normal input and live simulation.
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const { firstPersonView: view } = await import(/* @vite-ignore */ path);
    const world = (globalThis as any).__game.scene.getScene('world');
    Object.assign(world.state.player, { x: 40.5 * 16, y: 85.5 * 16 });
    world.gridMovement.lastSafe = null;
    world.snapRenderPoseToState();
    view.setThirdPerson(true);
    view.look.yawDegrees = 90;
    view.look.pitchDegrees = -18;
  });
  await page.waitForTimeout(900);
  await page.keyboard.down('w');
  try {
    const moving = await page.evaluate(async () => {
      const r = (globalThis as any).__renderer3d;
      const player = (globalThis as any).__game.scene.getScene('world').state.player;
      const x = player.x, y = player.y, times: number[] = [];
      const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
      let last = await frame(), strides = 0;
      for (let i=0; i<120; i++) {
        const now = await frame();
        times.push(now-last);
        last = now;
        if (['walk','run'].includes(r.playerRig.root.userData.animationMotion)) strides++;
      }
      times.sort((a,b) => a-b);
      return { tiles: Math.hypot(player.x-x,player.y-y)/16, strides, median: times[60], p95: times[113] };
    });
    console.log(project + '-moving', JSON.stringify(moving));
    expect(moving.tiles).toBeGreaterThan(1);
    expect(moving.strides).toBeGreaterThan(60);
    await page.screenshot({ path: folder + '/' + project + '-moving.png', scale: 'css' });
  } finally { await page.keyboard.up('w'); }
  expect(errors).toEqual([]);
});
