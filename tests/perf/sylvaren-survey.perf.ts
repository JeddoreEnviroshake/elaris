import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DEFAULT_WORLD_SEED, TILE_SIZE } from '../../src/config/platform';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('Sylvaren road, crossings and landmarks before landscape changes', async ({ page }, info) => {
  const mode = process.env.SYLVAREN_MODE ?? 'quality';
  const rate = Number(process.env.SYLVAREN_RATE ?? 1);
  const out = `tmp/sylvaren-survey/${process.env.PASS ?? 'before'}/${info.project.name}-${mode}-${rate}x`;
  mkdirSync(out, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d&graphics=' + mode);
  await waitForDebugHandles(page);

  const loadArea = async (seed: number, area: number, x: number, z: number) => {
    await page.evaluate(async ({ seed, area, x, z, size }) => {
      const g = globalThis as any;
      const world = g.__game.scene.getScene('world');
      const { createInitialState } = await import('/src/simulation/state.ts' as string);
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
      Object.assign(world.state, createInitialState(seed));
      enterWorldArea(world.state, area, 0);
      Object.assign(world.state.player, { level: 5, x: x * size, y: z * size });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      firstPersonView.setRequested('first-person');
      firstPersonView.setThirdPerson(false);
      firstPersonView.look.yawDegrees = 270;
      firstPersonView.look.pitchDegrees = 0;
      g.sylvarenView = firstPersonView;
      world.beginAreaTransition();
    }, { seed, area, x, z, size: TILE_SIZE });
    await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea,
      undefined, { timeout: 60_000 });
  };

  await loadArea(DEFAULT_WORLD_SEED, 1, 99, 85);
  await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const crossings = [];
  for (const [target, yaw] of [['2,0', 270], ['1,0', 90]] as const) {
    await page.evaluate(yaw => {
      const g = globalThis as any;
      const renderer = g.__renderer3d;
      const world = g.__game.scene.getScene('world');
      g.sylvarenView.look.yawDegrees = yaw;
      const result = g.sylvarenSample = { callbacks: [] as number[], draws: [] as number[], cpu: [] as number[],
        peakCalls: 0, peakTriangles: 0, covers: 0, revision: renderer.worldRevision };
      const finish = renderer.finish;
      const original = finish.render;
      const info = renderer.renderer.info;
      let last = 0, lastDraw = 0, frame = 0;
      finish.render = function (...args: unknown[]) {
        const now = performance.now();
        if (lastDraw) result.draws.push(now - lastDraw);
        lastDraw = now;
        const autoReset = info.autoReset;
        info.autoReset = false;
        info.reset();
        try { original.apply(this, args); }
        finally { info.autoReset = autoReset; }
        result.cpu.push(performance.now() - now);
        result.peakCalls = Math.max(result.peakCalls, info.render.calls);
        result.peakTriangles = Math.max(result.peakTriangles, info.render.triangles);
      };
      function sample(now: number) {
        if (last) result.callbacks.push(now - last);
        last = now;
        if (world.transitioningArea) result.covers++;
        frame = requestAnimationFrame(sample);
      }
      frame = requestAnimationFrame(sample);
      g.endSylvarenSample = () => {
        cancelAnimationFrame(frame);
        finish.render = original;
        return { ...result, memory: { ...renderer.renderer.info.memory },
          rebuilt: renderer.worldRevision !== result.revision, swap: renderer.getSnapshot().areaSwap };
      };
    }, yaw);
    await page.keyboard.down('KeyW');
    try {
      await page.waitForFunction(key => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === key,
        target, { timeout: 50_000, polling: 75 });
      if (target === '2,0') {
        // Reach the Arcanum's road junction, far enough to unload Verdant.
        await page.waitForFunction(x => (globalThis as any).__game.scene.getScene('world').state.player.x >= x,
          78 * TILE_SIZE, { timeout: 35_000, polling: 50 });
      } else await page.waitForTimeout(1400);
    } finally { await page.keyboard.up('KeyW'); }
    crossings.push({ target, ...await page.evaluate(() => (globalThis as any).endSylvarenSample()) });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  writeFileSync(out + '/crossings.json', JSON.stringify(crossings));

  for (const seed of [DEFAULT_WORLD_SEED, 731, 42]) {
    await loadArea(seed, 2, 2, 85);
    const survey = await page.evaluate(async () => {
      const g = globalThis as any;
      const s = g.__game.scene.getScene('world').state;
      const { siteViewsForArea } = await import('/src/presentation/siteViews.ts' as string);
      const { terrainAt } = await import('/src/simulation/landscape.ts' as string);
      const { townBuildingsInArea } = await import('/src/content/townBuildings.ts' as string);
      return {
        seed: s.seed,
        sites: siteViewsForArea(s),
        buildings: townBuildingsInArea('2,0').map((b: any) => ({ name: b.displayName, door: b.door, footprint: b.footprint })),
        road85: Array.from({ length: 160 }, (_, x) => terrainAt(s.seed, s.currentArea, x, 85)),
        footprints: s.buildings.map((b: any) => ({ x: b.tileX, y: b.tileY, type: b.definitionId })),
        clearedTiles: s.currentArea.landClearingTiles ?? [],
      };
    });
    writeFileSync(out + '/' + seed + '-survey.json', JSON.stringify(survey, null, 2));
    expect(survey.road85.every((tile: string) => tile === 'ground' || tile === 'bridge')).toBe(true);
    if (mode !== 'quality' || rate !== 1) continue;
    for (const [name, x, z, yaw] of [['entry', 2, 85, 270], ['woods', 36, 85, 270],
      ['arcanum', 78, 87, 0], ['moonwell', 102, 108, 0], ['crypt-road', 129, 85, 0],
      ['return', 9, 85, 90]] as const) {
      await page.evaluate(({ x, z, yaw, size }) => {
        const g = globalThis as any;
        const world = g.__game.scene.getScene('world');
        Object.assign(world.state.player, { x: x * size, y: z * size });
        world.gridMovement.lastSafe = null;
        world.snapRenderPoseToState();
        g.sylvarenView.look.yawDegrees = yaw;
      }, { x, z, yaw, size: TILE_SIZE });
      await page.waitForTimeout(600);
      await page.screenshot({ path: out + '/' + seed + '-' + name + '.png' });
    }
  }
  const savedPlot = await page.evaluate(async () => {
    const { createInitialState } = await import('/src/simulation/state.ts' as string);
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    const { terrainAt } = await import('/src/simulation/landscape.ts' as string);
    const { effectiveBuildingDimensions } = await import('/src/simulation/buildingGeometry.ts' as string);
    // Synthetic existing property at the proposed west approach.
    const state = createInitialState(924273);
    enterWorldArea(state, 2, 0);
    state.buildings.push({ id: 'survey-cache', definitionId: 'field-cache', tileX: 30, tileY: 91 });
    state.currentArea.landClearingTiles = ['30,91', '31,91'];
    enterWorldArea(state, 1, 0);
    enterWorldArea(state, 2, 0);
    const cache = state.buildings.find((b: { id: string }) => b.id === 'survey-cache');
    return {
      cache: cache && { x: cache.tileX, y: cache.tileY, ...effectiveBuildingDimensions(cache) },
      clearings: state.currentArea.landClearingTiles,
      terrain: terrainAt(state.seed, state.currentArea, 30, 91),
    };
  });
  expect(savedPlot.cache).toMatchObject({ x: 30, y: 91 });
  expect(savedPlot.clearings).toEqual(['30,91', '31,91']);
  writeFileSync(out + '/saved-plot.json', JSON.stringify(savedPlot));
  expect(errors).toEqual([]);
});
