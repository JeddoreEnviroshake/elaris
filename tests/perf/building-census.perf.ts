import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * What every town building costs to draw, seen from its own doorstep, standing
 * and ruined. Writes tmp/building-census.json. No timing: use shop-model for that.
 */
const AREAS = (process.env.AREAS ?? '0,0;1,0;2,0;-3,0;0,-3;-1,3;-2,-2;1,2;2,-2').split(';');

test('what every building costs', async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d'); await waitForDebugHandles(page);
  await page.evaluate(async () => { const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string); graphicsSettings.set('quality'); });
  const rows: unknown[] = [];
  for (const area of AREAS) for (const level of [1, 8]) {
    const found = await page.evaluate(async ({ area, level }) => {
      const g = globalThis as any, r = g.__renderer3d, world = g.__game.scene.getScene('world'), three = r.renderer;
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      const { townBuildingsInArea } = await import('/src/content/townBuildings.ts' as string);
      const { isTownBuildingStanding } = await import('/src/simulation/elarisFall.ts' as string);
      const { civicBuilding, civicBuildingTotalLays } = await import('/src/content/civicBuild.ts' as string);
      const { elarisEntranceFrame } = await import('/src/three/elarisTownArt.ts' as string);
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const frames = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
      const [x, y] = area.split(',').map(Number), state = world.state;
      state.player.level = level;
      if (state.currentArea.key !== area) enterWorldArea(state, x, y);
      const buildings = townBuildingsInArea(area);
      for (const b of buildings) if (b.district && b.civicId) state.civic.lays[b.civicId] = level === 1 ? 0 : civicBuildingTotalLays(civicBuilding(b.civicId));
      state.player.x = 80 * 16; state.player.y = 85 * 16; world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      r.rebuildWorld(); view.setRequested('first-person'); view.setThirdPerson(false);
      const root = (b: any) => r.scene.getObjectsByProperty('name', `town.${b.id}`).find((o: any) => Math.abs(o.position.x - b.footprint.tileX - b.footprint.tilesWide / 2) < .1);
      const until = performance.now() + 15_000;
      while (performance.now() < until && !buildings.every((b: any) => root(b) && (b.id === 'arena' || root(b).userData.quaterniusReady))) await frames(5);
      await new Promise((done) => setTimeout(done, 900));
      const out = [];
      for (const b of buildings) {
        const f = elarisEntranceFrame(b), at = root(b), away = b.id === 'arena' ? 8 : 5.5;
        if (!at) { out.push({ area, name: b.displayName, missing: true }); continue; }
        state.player.x = Math.round((at.position.x + f.x + Math.sin(f.rotation) * away) * 16); state.player.y = Math.round((at.position.z + f.z + Math.cos(f.rotation) * away) * 16);
        world.gridMovement.lastSafe = null; world.snapRenderPoseToState(); view.look.yawDegrees = f.rotation * 180 / Math.PI; view.look.pitchDegrees = 5;
        const finish = r.finish, own = Object.hasOwn(finish, 'render'), render = finish.render; let calls = 0;
        finish.render = function (...args: unknown[]) { three.info.autoReset = false; three.info.reset(); render.apply(this, args); calls = Math.max(calls, three.info.render.calls); three.info.autoReset = true; };
        const count = async (shown: boolean) => { at.visible = shown; await frames(4); calls = 0; await frames(8); return calls; };
        await frames(6); const on = await count(true), off = await count(false); at.visible = true; if (own) finish.render = render; else delete finish.render;
        let triangles = 0; const materials = new Set(), textures = new Set();
        at.traverseVisible((o: any) => { if (!o.isMesh) return; materials.add(o.material); for (const v of Object.values(o.material) as any[]) if (v?.isTexture) textures.add(v); triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
        out.push({ area, id: b.id, name: b.displayName, district: b.district, level, standing: isTownBuildingStanding(state, b), size: `${b.footprint.tilesWide}x${b.footprint.tilesHigh}`, draws: on - off, materials: materials.size, maps: textures.size, triangles: Math.round(triangles) });
      }
      return out;
    }, { area, level });
    rows.push(...found);
    for (const row of found as any[]) console.log(row.missing ? `${row.area} ${row.name} MISSING` : `${row.area} | ${row.name} | ${row.size} | L${row.level} ${row.standing ? 'standing' : 'down'} | draws ${row.draws} mats ${row.materials} maps ${row.maps} tris ${row.triangles}`);
  }
  mkdirSync('tmp', { recursive: true }); writeFileSync('tmp/building-census.json', JSON.stringify(rows, null, 1));
});
