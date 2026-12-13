import { expect, test } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from '../e2e/app';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';

test('route detail preserves property, freezes motion, and crosses the north border', async ({ page }, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text())) errors.push(m.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, 'graphics=performance', 60000); await waitForDebugHandles(page);
  const fixture = createInitialState(731); fixture.onboarding = createOpeningChapter(731, true);
  enterWorldArea(fixture, 0, -1); fixture.player.x = 62 * 16; fixture.player.y = 127 * 16;
  fixture.inventory.wood = 37; fixture.coins = 321; fixture.silverfall = { surveyed: true, shortcutOpen: true };
  fixture.buildings.push({ id: 'route-existing-floor', definitionId: 'wood-floor', tileX: 50, tileY: 131 });
  fixture.currentArea.landClearingTiles = ['50,131'];
  fixture.raiders = []; fixture.wildCreatures = []; fixture.gameBalance.outlands.sitesPerArea = 0;
  await page.evaluate(state => {
    const s = (globalThis as any).__game.scene.getScene('world'); Object.assign(s.state, state);
    s.snapRenderPoseToState(); s.beginAreaTransition();
  }, fixture);
  await page.waitForFunction(() => {
    const g = globalThis as any; return g.__renderer3d.areaKey === '0,-1' && !g.__renderer3d.areaPreparing && !g.__game.scene.getScene('world').transitioningArea;
  });
  const selected = await page.evaluate(() => {
    const r = (globalThis as any).__renderer3d, scenery = r.world.routeScenery;
    const patch = scenery.patches.find((p: any) => p.group.visible && p.instances.some((i: any) => i.mesh.name === 'route.grass' && i.positions.length));
    const entry = patch.instances.find((i: any) => i.mesh.name === 'route.grass');
    const point = entry.positions[0];
    (globalThis as any).__routeQa = { mesh: entry.mesh, point };
    const onLegacyPlot = scenery.patches.flatMap((p: any) => p.instances.flatMap((i: any) => i.positions))
      .some((p: any) => Math.floor(p.x) === 50 && Math.floor(p.z) === 131);
    return { x: Math.floor(point.x), z: Math.floor(point.z), onLegacyPlot, breeze: scenery.breeze.value, performance: r.performanceMode };
  });
  expect(selected.onLegacyPlot).toBe(false); expect(selected.breeze).toBe(0); expect(selected.performance).toBe(true);
  await page.evaluate(p => {
    const s = (globalThis as any).__game.scene.getScene('world');
    s.state.buildings.push({ id: 'route-new-floor', definitionId: 'wood-floor', tileX: p.x, tileY: p.z });
  }, selected);
  await expect.poll(() => page.evaluate(() => {
    const a = (globalThis as any).__routeQa.mesh.instanceMatrix.array;
    return Math.abs(a[0]) + Math.abs(a[5]) + Math.abs(a[10]);
  })).toBe(0);
  await page.evaluate(() => {
    const s = (globalThis as any).__game.scene.getScene('world'); s.state.buildings = s.state.buildings.filter((b: any) => b.id !== 'route-new-floor');
  });
  await expect.poll(() => page.evaluate(() => {
    const a = (globalThis as any).__routeQa.mesh.instanceMatrix.array; return Math.abs(a[0]) + Math.abs(a[5]) + Math.abs(a[10]);
  })).toBeGreaterThan(0);
  await page.evaluate(async () => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.setRequested('first-person');
  });
  await page.waitForFunction(() => (globalThis as any).__renderer3d.getSnapshot().firstPerson);
  await page.screenshot({ path: info.outputPath('performance-reduced-motion.png') });
  await page.evaluate(async () => {
    await (globalThis as any).__controller.saveCritical(); await (globalThis as any).__controller.flush();
  });
  await reloadApp(page, 60000); await waitForDebugHandles(page);
  const saved = await page.evaluate(() => {
    const s = (globalThis as any).__game.scene.getScene('world').state;
    return { wood: s.inventory.wood, coins: s.coins, silverfall: s.silverfall, floor: s.buildings.some((b: any) => b.id === 'route-existing-floor') };
  });
  expect(saved).toEqual({ wood: 37, coins: 321, silverfall: { surveyed: true, shortcutOpen: true }, floor: true });
  await page.evaluate(async () => {
    const g = globalThis as any, s = g.__game.scene.getScene('world');
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.setRequested('overhead'); enterWorldArea(s.state, 0, 0);
    s.state.player.x = 80 * 16; s.state.player.y = 3 * 16; s.snapRenderPoseToState(); s.beginAreaTransition();
  });
  await page.waitForFunction(() => (globalThis as any).__renderer3d.spare?.ready, undefined, { timeout: 60000 });
  const before = await page.evaluate(() => (globalThis as any).__renderer3d.worldRevision);
  await page.keyboard.down('w');
  try { await page.waitForFunction(() => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === '0,-1', undefined, { timeout: 15000 }); }
  finally { await page.keyboard.up('w'); }
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.areaKey)).toBe('0,-1');
  const crossing = await page.evaluate(() => {
    const g = globalThis as any, r = g.__renderer3d;
    return { revision: r.worldRevision, preparing: r.areaPreparing, route: !!r.worldRoot.getObjectByName('route.natural-details') };
  });
  expect(crossing).toEqual({ revision: before, preparing: false, route: true });
  await page.screenshot({ path: info.outputPath('north-border-crossing.png') });
  expect(errors).toEqual([]);
});
