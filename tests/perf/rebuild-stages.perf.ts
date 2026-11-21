import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Times each stage of the 3D renderer's whole-area build on a walking area
 * change, so Phase 2 step 2 knows which stages must be split across frames
 * when the destination is built ahead.
 */
test('rebuild stage timings', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const tables: string[] = [];
  for (const [x, y] of [[1, 0], [0, 0], [-1, 1], [0, 0]] as const) {
    const result = await page.evaluate(async ({ x, y }) => {
      const g = globalThis as any;
      const scene = g.__game.scene.getScene('world');
      const renderer = g.__renderer3d;
      const areas = await import('/src/simulation/areas.ts' as string);
      const times = new Map<string, number>();
      const restore: Array<() => void> = [];
      const wrap = (target: any, name: string, label = name): void => {
        const original = target[name];
        if (typeof original !== 'function') return;
        target[name] = function (...args: unknown[]) {
          const startedAt = performance.now();
          try { return original.apply(this, args); } finally {
            times.set(label, (times.get(label) ?? 0) + performance.now() - startedAt);
          }
        };
        restore.push(() => { target[name] = original; });
      };
      for (const name of ['rebuildWorldNow', 'buildLandscapeTerrain', 'buildHeroEnvironment', 'buildTownBuilding', 'buildArena',
        'buildTownDefences', 'buildWaterTemple', 'buildTownPaths', 'buildRegionalLandmark', 'buildFieldSites',
        'buildSanctuaryBeacon', 'syncEntities', 'buildResourceNode', 'buildPlacedStructure']) wrap(renderer, name);
      wrap(renderer.terrainRelief, 'rebuild', 'terrainRelief.rebuild');
      wrap(renderer.terrainRelief, 'groundGeometry', 'terrainRelief.groundGeometry');
      wrap(renderer.templePlaceholders, 'rebuild', 'templePlaceholders.rebuild');
      const continuation = await import('/src/three/areaContinuationScenery.ts' as string);
      wrap(continuation.ContinuationScenery.prototype, 'build', 'ContinuationScenery.build');
      const vegetation = await import('/src/three/vegetationStream.ts' as string).catch(() => null);
      if (vegetation?.VegetationStream) wrap(vegetation.VegetationStream.prototype, 'update', 'VegetationStream.update');
      const entrance = await import('/src/three/townEntrance.ts' as string);
      wrap(entrance.TownEntrance.prototype, 'build', 'TownEntrance.build');
      areas.enterWorldArea(scene.state, x, y);
      scene.snapRenderPoseToState();
      scene.beginAreaTransition();
      await new Promise<void>((resolve) => {
        const poll = (): void => { if (!scene.transitioningArea) resolve(); else setTimeout(poll, 20); };
        poll();
      });
      for (const undo of restore.reverse()) undo();
      return { name: scene.state.currentArea.name as string, times: [...times].sort((a, b) => b[1] - a[1]) };
    }, { x, y });
    tables.push(`\n${result.name}\n${result.times.map(([k, v]) => `  ${k.padEnd(32)} ${v.toFixed(1)} ms`).join('\n')}`);
  }
  console.log(tables.join('\n'));
});
