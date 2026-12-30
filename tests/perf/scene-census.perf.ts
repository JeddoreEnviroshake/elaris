import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * What the renderer's CPU walks every frame: scene-graph size, how many
 * objects re-derive their matrix, draw calls, materials and textures.
 * Three's per-frame CPU (updateMatrixWorld, projectObject, uniform uploads)
 * scales with these counts, which is what drops frames on a phone.
 *
 * Takes a census at a few spots (open road, Elaris town) while standing and
 * after a short sprint, in first person.
 *
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts scene-census --project=desktop
 */

const SPOTS: Array<{ label: string; area: [number, number]; tile: [number, number] }> = [
  { label: 'verdant-road', area: [1, 0], tile: [80, 80] },
  { label: 'elaris-town', area: [0, 0], tile: [80, 80] },
];

test('scene census', async ({ page }, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const results: unknown[] = [];
  for (const spot of SPOTS) {
    await page.evaluate(async ({ area, tile }) => {
      const areas = await import('/src/simulation/areas.ts' as string);
      const scene = (globalThis as any).__game.scene.getScene('world');
      areas.enterWorldArea(scene.state, area[0], area[1]);
      scene.state.player.x = tile[0] * 16 + 8; scene.state.player.y = tile[1] * 16 + 8;
      scene.snapRenderPoseToState();
      scene.beginAreaTransition();
    }, spot);
    await page.waitForFunction(() => {
      const g = globalThis as any; const scene = g.__game.scene.getScene('world');
      return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
    }, undefined, { timeout: 30_000 });
    await page.waitForTimeout(4_000);
    const census = () => page.evaluate(() => {
      const r = (globalThis as any).__renderer3d;
      const three = r.renderer;
      let objects = 0, autoMatrix = 0, meshes = 0, visibleMeshes = 0, instanced = 0, instances = 0, lights = 0, skinned = 0;
      const materials = new Set<unknown>(), geometries = new Set<unknown>();
      const topLevel: Record<string, number> = {};
      const scenes = [r.scene, r.firstPersonHands?.scene].filter(Boolean);
      for (const s of scenes) for (const root of s.children) {
        let count = 0;
        root.traverse((o: any) => {
          count++; objects++;
          if (o.matrixAutoUpdate) autoMatrix++;
          if (o.isLight) lights++;
          if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
            meshes++;
            let shown = true; for (let p = o; p; p = p.parent) if (!p.visible) { shown = false; break; }
            if (shown) visibleMeshes++;
            if (o.isInstancedMesh) { instanced++; instances += o.count; }
            if (o.isSkinnedMesh) skinned++;
            for (const m of [o.material].flat()) if (m) materials.add(m);
            if (o.geometry) geometries.add(o.geometry);
          }
        });
        const name = root.name || root.type;
        topLevel[name] = (topLevel[name] ?? 0) + count;
      }
      // Draw calls of one real frame (info resets each render; composer renders several passes).
      const info = three.info;
      return {
        objects, autoMatrix, meshes, visibleMeshes, instanced, instances, lights, skinned,
        materials: materials.size, geometries: geometries.size,
        programs: info.programs?.length ?? null, textures: info.memory.textures, geometriesGpu: info.memory.geometries,
        calls: info.render.calls, triangles: info.render.triangles,
        biggestRoots: Object.entries(topLevel).sort((a, b) => b[1] - a[1]).slice(0, 12),
      };
    });
    // three.info.render accumulates across the composer passes only if autoReset is off; read it after a frame.
    await page.evaluate(() => { const r = (globalThis as any).__renderer3d.renderer; r.info.autoReset = false; r.info.reset(); });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const standing = await census();
    await page.evaluate(() => { const r = (globalThis as any).__renderer3d.renderer; r.info.autoReset = true; });
    await page.locator('canvas').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press('Shift');
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3_000); await page.keyboard.up('KeyW');
    await page.keyboard.press('Shift');
    await page.evaluate(() => { const r = (globalThis as any).__renderer3d.renderer; r.info.autoReset = false; r.info.reset(); });
    await page.evaluate(() => new Promise(requestAnimationFrame));
    const afterSprint = await census();
    await page.evaluate(() => { const r = (globalThis as any).__renderer3d.renderer; r.info.autoReset = true; });
    results.push({ spot: spot.label, standing, afterSprint });
  }
  console.log(JSON.stringify({ project: testInfo.project.name, results }, null, 2));
});
