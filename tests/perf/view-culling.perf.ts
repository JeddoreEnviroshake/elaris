import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * The tighter view test must never change the picture. Each instant is drawn
 * twice in one JS task, with Three's sphere alone and with the box test too,
 * so time, wind, actors and light stay fixed, and every pixel is compared
 * while the camera sweeps all the way round. Performance mode must match
 * exactly. Quality blends two samples per pixel, and there an unchanged draw
 * already differs from itself by a step in a few pixels, now and then by two.
 * One step is allowed, and any other mismatch has to survive four redraws: a
 * missing object does. The last tests show that a wrong box does get caught.
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts view-culling --project=desktop
 */
interface Place { name: string; area?: [number, number]; at: [number, number] | 'peak' | 'valley'; third?: boolean; phase?: 'dusk' | 'night'; raid?: boolean; base?: boolean; neighbour?: boolean; temple?: string }
const PLACES: Record<string, Place[]> = {
  town: [
    { name: 'town square', at: [80.5, 83.5] },
    { name: 'player base', at: [64.5, 112.5], base: true },
    { name: 'raid', at: [72.5, 108.5], raid: true, third: true },
    { name: 'lake', at: [24.5, 43.5], third: true },
    { name: 'north border', at: [80.5, 4.5], neighbour: true },
  ],
  hills: [
    { name: 'hilltop', area: [0, -3], at: 'peak' },
    { name: 'valley', at: 'valley', third: true },
    { name: 'low sun', at: 'peak', phase: 'dusk' },
    { name: 'night', at: 'valley', phase: 'night' },
  ],
  regions: [
    { name: 'Silverfall', area: [0, -1], at: 'valley' },
    { name: 'Verdant Reach', area: [1, 0], at: 'peak' },
    { name: 'far east', area: [2, 0], at: 'peak', third: true },
    { name: 'north east', area: [2, -2], at: 'valley' },
    { name: 'north west', area: [-2, -2], at: 'valley', third: true },
  ],
  temples: [
    { name: 'Water Temple', area: [-3, 3], at: [80.5, 113.5], temple: 'water' },
    { name: 'Air Temple', area: [3, -3], at: [80.5, 133.5], temple: 'air' },
    { name: 'Fire Temple', area: [-3, -3], at: [80.5, 133.5], temple: 'fire' },
  ],
};

/** Not from drawing: Three's compile poll trips over a material disposed under it. Seen without the box test too (2026-12-27). */
const isKnownBug = (message: string): boolean => message.includes("reading 'isReady'");

interface Sweep { views: number; wrongViews: string[]; changed: number; flickers: number; blank: number; before: number; after: number; trianglesBefore: number; trianglesAfter: number; error: number; raiders: number }

async function sweep(page: Page, info: TestInfo, mode: string, places: Place[]): Promise<Sweep[]> {
  const results: Sweep[] = [];
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, `render=3d&graphics=${mode}`, 90_000);
  await waitForDebugHandles(page);
  for (const place of places) {
    await page.evaluate(async (place) => {
      const g = globalThis as any, world = g.__game.scene.getScene('world'), state = world.state, r = g.__renderer3d;
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      state.player.hp = state.player.maxHp = 10_000; state.raiders = [];
      const arrive = async (): Promise<void> => {
        world.gridMovement.lastSafe = null; world.snapRenderPoseToState(); world.beginAreaTransition();
        for (let i = 0; i < 1200 && (i < 5 || world.transitioningArea || r.areaKey !== state.currentArea.key); i++) await new Promise(requestAnimationFrame);
      };
      if (state.templeInstance) state.templeInstance = null;
      if (place.area) {
        const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
        enterWorldArea(state, ...place.area); await arrive();
      }
      if (place.temple) {
        const { enterTemple } = await import('/src/simulation/temples.ts' as string);
        const { unlockMagic } = await import('/src/simulation/magicStatus.ts' as string);
        if (place.temple === 'fire') state.elementalTemples.temples.earth.rewardClaimed = true;
        for (const spell of ['fireball', 'levitation', 'shield']) unlockMagic(state, spell);
        const [x, z] = place.at as [number, number];
        Object.assign(state.player, { x: Math.round(x * 16), y: Math.round(z * 16) });
        state.elementalTemples.temples[place.temple].gateOpen = true;
        if (place.temple === 'air') state.magicShieldUntilTick = state.tick + 99_999;
        const entered = enterTemple(state, place.temple);
        if (!entered.ok) throw Error(entered.message);
        await arrive(); view.setRequested('first-person'); view.setThirdPerson(false); return;
      }
      let spot = place.at as [number, number];
      if (typeof place.at === 'string') {
        let best = -Infinity;
        for (let x = 20; x < 140; x++) for (let z = 20; z < 140; z++) {
          const here = r.terrainRelief.heightAt(x + .5, z + .5);
          // The valley is the flattest ground with the most hill beside it.
          const score = place.at === 'peak' ? here : Math.max(...[[8, 0], [-8, 0], [0, 8], [0, -8]].map(([dx, dz]) => r.terrainRelief.heightAt(x + dx!, z + dz!))) - here * 2;
          if (score > best) { best = score; spot = [x + .5, z + .5]; }
        }
      }
      Object.assign(state.player, { x: Math.round(spot[0] * 16), y: Math.round(spot[1] * 16) });
      if (place.base) {
        const template = { hp: 100, maxHp: 100, rotated: false };
        for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) for (const definitionId of ['wood-ceiling', 'wood-floor', ...(x ? [] : ['wood-wall'])])
          state.buildings.push({ ...template, id: `${definitionId}-${x}-${z}`, definitionId, tileX: 62 + x, tileY: 104 + z, ...(definitionId === 'wood-ceiling' ? { ceilingLevel: 1 } : definitionId === 'wood-wall' ? { boundaryEdge: 'west' } : {}) });
      }
      if (place.raid) state.raiders = Array.from({ length: 8 }, (_, i) => ({ id: `cull-${i}`, kindId: (['scavenger', 'breaker', 'stalker', 'spitter'] as const)[i % 4], x: state.player.x + Math.round(Math.cos(i) * 90), y: state.player.y + Math.round(Math.sin(i) * 90),
        hp: 9000, maxHp: 9000, level: 1, targetBuildingId: null, nextAttackTick: state.tick + 99_999, roaming: true, homeX: state.player.x, homeY: state.player.y }));
      world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      view.setRequested('first-person'); view.setThirdPerson(!!place.third);
    }, place);
    if (place.neighbour) await page.waitForFunction(() => !!(globalThis as any).__renderer3d.shownNeighbour, undefined, { timeout: 45_000 });
    await page.waitForTimeout(1500);
    const result: Sweep = await page.evaluate(async ({ place, allowed }) => {
      const { viewCulling } = await import('/src/three/viewCulling.ts' as string);
      const r = (globalThis as any).__renderer3d, camera = r.activeCamera(), sun = r.sun;
      const gl = r.renderer.getContext() as WebGL2RenderingContext;
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, shadows = r.renderer.shadowMap;
      const auto = shadows.autoUpdate, sunAt = sun.position.clone(), turned = camera.quaternion.clone(), light = sun.intensity;
      if (place.phase === 'dusk') { sun.position.set(sun.target.position.x + 40, sun.target.position.y + 7, sun.target.position.z + 12); }
      if (place.phase === 'night') sun.intensity *= .15;
      sun.updateMatrixWorld();
      const euler = camera.rotation.clone().reorder('YXZ'), slots = [r.world, r.shownNeighbour].filter(Boolean);
      gl.getError(); // Left by the bug noted at isKnownBug, before this sweep.
      const draw = (boxes: boolean, pixels: Uint8Array): { calls: number; triangles: number } => {
        viewCulling.boxes = boxes; shadows.needsUpdate = true;
        r.finish.render(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return { calls: r.finish.stats.drawCalls, triangles: r.finish.stats.triangles };
      };
      const before = new Uint8Array(w * h * 4), after = new Uint8Array(w * h * 4);
      const out = { views: 0, wrongViews: [] as string[], changed: 0, flickers: 0, blank: 0, raiders: r.raiderVisuals.size, before: 0, after: 0, trianglesBefore: 0, trianglesAfter: 0, error: 0 };
      for (const pitch of [-75, -30, -8, 12, 50]) for (let yaw = 0; yaw < 360; yaw += pitch === -8 ? 15 : 40) {
        camera.rotation.set(pitch * Math.PI / 180, euler.y + yaw * Math.PI / 180, 0, 'YXZ'); camera.updateMatrixWorld();
        for (const slot of slots) slot.terrainVisibility.update(camera, slot.origin, r.performanceMode);
        const old = draw(false, before), now = draw(true, after);
        let wrong: number[] = [];
        let lit = false;
        for (let i = 0; i < before.length; i++) { if (Math.abs(before[i]! - after[i]!) > allowed) wrong.push(i); if (i % 4 !== 3 && before[i]) lit = true; }
        const seen = wrong.length;
        for (let again = 0; again < 4 && wrong.length; again++) {
          draw(false, before); draw(true, after);
          wrong = wrong.filter(i => Math.abs(before[i]! - after[i]!) > allowed);
        }
        const changed = wrong.length;
        out.flickers += seen - changed;
        out.views++; out.changed += changed; if (!lit) out.blank++;
        if (changed) out.wrongViews.push(`${pitch}/${yaw}: ${changed}`);
        out.before += old.calls; out.after += now.calls; out.trianglesBefore += old.triangles; out.trianglesAfter += now.triangles;
      }
      out.error = gl.getError(); viewCulling.boxes = true; shadows.autoUpdate = auto;
      camera.quaternion.copy(turned); camera.updateMatrixWorld(); sun.position.copy(sunAt); sun.intensity = light; sun.updateMatrixWorld();
      r.reliefGround?.geometry.setDrawRange(0, Infinity);
      return out;
    }, { place, allowed: mode === 'quality' ? 1 : 0 });
    const fewer = (a: number, b: number): string => `${Math.round(a / result.views)} → ${Math.round(b / result.views)} (−${Math.round((1 - b / a) * 100)}%)`;
    console.log(`${mode} | ${place.name} | ${result.views} views | draws ${fewer(result.before, result.after)} | triangles ${fewer(result.trianglesBefore, result.trianglesAfter)} | pixels changed ${result.changed}, flickers ${result.flickers}`, result.wrongViews.slice(0, 6).join('; '));
    expect(result.blank).toBe(0);
    expect(result.error).toBe(0);
    if (place.raid) expect(result.raiders).toBe(8);
    await page.screenshot({ path: info.outputPath(`${place.name}.png`), scale: 'css' });
    results.push(result);
  }
  return results;
}

for (const mode of ['quality', 'performance']) for (const [group, places] of Object.entries(PLACES)) {
  test(`the box test keeps every pixel: ${group}, ${mode}`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', error => { if (!isKnownBug(error.message)) errors.push(error.message); });
    const results = await sweep(page, info, mode, places);
    results.forEach((result, i) => {
      expect.soft(result.changed, places[i]!.name).toBe(0);
      expect.soft(result.after, places[i]!.name).toBeLessThanOrEqual(result.before);
    });
    expect(errors).toEqual([]);
  });
}

for (const [fault, find, replace] of [
  ['too small', 'const MARGIN = 1;', 'const MARGIN = -3;'],
  ['not lifted by the hills', 'const rise = HEIGHT_RANGE / 2;', 'const rise = 0;'],
] as const) test(`the comparison catches a box that is ${fault}`, async ({ page }, info) => {
  await page.route('**/src/three/viewCulling.ts*', async route => {
    const response = await route.fetch(), body = await response.text();
    expect(body).toContain(find);
    await route.fulfill({ response, body: body.replace(find, replace) });
  });
  const [result] = await sweep(page, info, 'performance', [PLACES['hills']![0]!]);
  expect(result!.changed).toBeGreaterThan(1000);
});
