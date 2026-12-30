import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { wildernessBluffs } from '../../src/content/wildernessLandforms';
import { terrainAt, terrainCapabilities } from '../../src/simulation/landscape';
import { HIGHLAND_FORMATIONS } from '../../src/content/highlandFormations';
import { reconcileQuestProgress } from '../../src/simulation/progression';
import { wildernessPlatforms } from '../../src/content/wildernessLandforms';
import { platformContains, platformTopAt } from '../../src/content/templeElevation';
import { SPLITBACK_CLIMB } from '../../src/content/splitbackRidge';
import { PALE_TABLE_CLIMB } from '../../src/content/paleTable';
import { EMBER_TEETH_CLIMB } from '../../src/content/emberTeeth';
import { hasRegionalHighlands, regionalHighlandPlan, regionalHighlandClimb } from '../../src/content/regionalHighlands';
import { cinderQuarryPlan, quarryClimb, quarryPoint } from '../../src/content/cinderpostQuarry';
import { TICKS_PER_SECOND } from '../../src/config/balance';

const seed = 731;
async function look(page: Page, mode: 'overhead' | 'first-person', yaw = 0, pitch = -15) {
  await page.evaluate(async ({ mode, yaw, pitch }) => {
    const path = '/src/three/firstPersonView.ts', view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.setRequested(mode); await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch; (globalThis as any).__walkView = view;
  }, { mode, yaw, pitch });
}
/**
 * Walk to a point with W held, steering at it every frame as a player does. One
 * slow frame covers more than a tile, so a walk aimed only once can step over its
 * target and carry on out of the area.
 */
async function walkTo(page: Page, target: { x: number; y: number }): Promise<void> {
    const from = await page.evaluate(() => {
      const p = (globalThis as any).__game.scene.getScene('world').state.player; return { x: p.x / 16, y: p.y / 16 };
    });
    const yaw = Math.atan2(from.x - target.x, from.y - target.y) * 180 / Math.PI;
    await look(page, 'first-person', yaw, -8);
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(target => {
        const p = (globalThis as any).__game.scene.getScene('world').state.player;
        (globalThis as any).__walkView.look.yawDegrees = Math.atan2(p.x / 16 - target.x, p.y / 16 - target.y) * 180 / Math.PI;
        return Math.hypot(p.x / 16 - target.x, p.y / 16 - target.y) < .45;
      }, target, { timeout: 20000, polling: 'raf' });
    } finally { await page.keyboard.up('w'); }
}
async function setup(page: Page, x: number, y: number, px: number, py: number) {
  const state = createInitialState(seed); state.onboarding = createOpeningChapter(seed, true); enterWorldArea(state, x, y);
  state.player.x = Math.round(px * 16); state.player.y = Math.round(py * 16);
  state.raiders = []; state.wildCreatures = []; state.gameBalance.defense.roamersPerArea = 0; state.gameBalance.outlands.sitesPerArea = 0;
  reconcileQuestProgress(state); state.claimedQuestRewardIds = [...state.completedQuestIds];
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world'); Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null; scene.gridMovement.grounded = true;
  }, state);
  await page.waitForFunction(key => (globalThis as any).__renderer3d.areaKey === key && !(globalThis as any).__renderer3d.areaPreparing, `${x},${y}`, { timeout: 45000 });
  const banner = page.getByTestId('quest-complete-banner');
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(100);
    if (!(await banner.isVisible())) break;
    if (await banner.isEnabled()) await banner.click();
  }
  await expect(banner).toBeHidden();
  await look(page, 'first-person');
}

test('wilderness bluffs climb and rivers, hills, banks and maps render across the world', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error' && /VALIDATE_STATUS|shader error/i.test(msg.text())) errors.push(msg.text()); });
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const regions = [];
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    const area = describeArea(seed, x, y); if (area.theme === 'forest' && wildernessBluffs(seed, area).some(b => !b.formation)) regions.push(area);
  }
  const overlook = regions[0]!, bluff = wildernessBluffs(seed, overlook)[0]!;
  await setup(page, overlook.x, overlook.y, bluff.x + 15, bluff.y + bluff.h + bluff.rise / 550 + 1);
  const topY = bluff.y + (bluff.tiers === 3 ? 11 : 8);
  await page.keyboard.down('w');
  try { await page.waitForFunction(target => (globalThis as any).__game.scene.getScene('world').state.player.y <= target * 16, topY, { timeout: 20000 }); }
  finally { await page.keyboard.up('w'); }
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation)).toBe(bluff.rise * bluff.tiers);
  await look(page, 'overhead'); await page.screenshot({ path: info.outputPath('wilderness-highland-bluffs.png') });
  const riverArea = describeArea(seed, 0, 1);
  const bankX = Array.from({ length: 138 }, (_, i) => i + 10).find(x => terrainAt(seed, riverArea, x, 85) === 'ground'
    && terrainCapabilities(terrainAt(seed, riverArea, x - 1, 85)).boatable)!;
  expect(bankX).toBeDefined(); await setup(page, 0, 1, bankX + .75, 85.5);
  await look(page, 'first-person', 90, -12); await page.screenshot({ path: info.outputPath('wilderness-river-valley.png') });
  const water = await page.evaluate(() => (globalThis as any).__renderer3d.worldRoot.getObjectByName('wilderness.water-surface')?.geometry.getAttribute('position').count);
  expect(water).toBeGreaterThan(1000);
  await setup(page, 1, 1, 74, 85);
  await look(page, 'overhead'); await page.screenshot({ path: info.outputPath('wilderness-rolling-country.png') });
  await page.getByRole('button', { name: 'Open full-screen map', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The Lands of Elaris' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('wilderness-atlas.png') });
  await page.getByRole('button', { name: 'Close large map', exact: true }).click();
  expect(errors).toEqual([]);
});

test('rolling terrain crosses into the real neighbouring wilderness without a height reset or missing water mesh', async ({ page }) => {
  test.setTimeout(120000); await openApp(page, '', 45000); await waitForDebugHandles(page);
  const left = describeArea(seed, 1, 1), right = describeArea(seed, 2, 1);
  const y = Array.from({ length: 12 }, (_, i) => 20 + i * 10).find(z =>
    [155, 156, 157, 158, 159].every(x => terrainCapabilities(terrainAt(seed, left, x, z)).walkable)
      && [0, 1, 2, 3, 4, 5].every(x => terrainCapabilities(terrainAt(seed, right, x, z)).walkable))!;
  expect(y).toBeDefined(); await setup(page, 1, 1, 156, y);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.spare?.ready, undefined, { timeout: 45000 });
  await page.keyboard.down('d');
  try { await page.waitForFunction(() => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === '2,1', undefined, { timeout: 15000 }); }
  finally { await page.keyboard.up('d'); }
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.areaKey)).toBe('2,1');
  expect(await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBe(0);
  expect(await page.evaluate(() => !!(globalThis as any).__renderer3d.worldRoot.getObjectByName('wilderness.water-surface'))).toBe(true);
});

test('Ironwatch mountain trial renders three formations in first person, third person and overhead', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error' && /VALIDATE_STATUS|shader error/i.test(msg.text())) errors.push(msg.text()); });
  const performance = info.project.name === 'phone-viewport';
  if (performance) await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, `graphics=${performance ? 'performance' : 'quality'}`, 45000); await waitForDebugHandles(page);
  const area = describeArea(seed, 0, -3), bluffs = wildernessBluffs(seed, area);
  expect(bluffs.map(b => b.formation)).toEqual(HIGHLAND_FORMATIONS.map(p => p.kind));
  for (const bluff of bluffs) {
    const north = bluff.y + bluff.h + 19 > 154;
    await setup(page, 0, -3, bluff.x + bluff.w / 2, north ? bluff.y - 19 : bluff.y + bluff.h + 19);
    // A quiet daytime fixture, with no clouds from an unrelated danger phase.
    await page.evaluate(() => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      scene.state.tick = 1800;
      scene.snapRenderPoseToState();
    });
    for (const mode of ['first-person', 'third-person', 'overhead'] as const) {
      if (mode === 'overhead') {
        const x = bluff.x + bluff.w / 2, y = bluff.y + bluff.h / 2;
        const elevation = Math.max(0, ...wildernessPlatforms(seed, area).filter(p => platformContains(p, x, y)).map(p => platformTopAt(p, x, y)));
        await page.evaluate(({ x, y, elevation }) => {
          const scene = (globalThis as any).__game.scene.getScene('world');
          scene.state.player.x = x * 16; scene.state.player.y = y * 16; scene.state.player.elevation = elevation;
          scene.snapRenderPoseToState(); scene.gridMovement.lastSafe = null;
        }, { x, y, elevation });
      }
      await page.evaluate(async ({ mode, north }) => {
        const path = '/src/three/firstPersonView.ts', view = (await import(/* @vite-ignore */ path)).firstPersonView;
        view.setRequested(mode === 'overhead' ? 'overhead' : 'first-person');
        view.setThirdPerson(mode === 'third-person'); view.setThirdPersonZoom(6);
        view.look.yawDegrees = north ? 180 : 0; view.look.pitchDegrees = mode === 'overhead' ? 0 : 6;
      }, { mode, north });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: info.outputPath(`ironwatch-${bluff.formation}-${mode}.png`) });
    }
  }
  const materials = await page.evaluate(() => {
    const names = new Set<string>();
    (globalThis as any).__renderer3d.worldRoot.traverse((o: any) => {
      if (o.isMesh && o.material?.name?.startsWith('highland.')) names.add(o.material.name);
    });
    return [...names];
  });
  expect(materials.filter(n => n.endsWith('.rock'))).toHaveLength(3);
  await info.attach('render-budget', { contentType: 'application/json', body: JSON.stringify(await page.evaluate(() => {
    const r = (globalThis as any).__renderer3d, s = r.getSnapshot();
    return { mode: s.graphicsMode, draws: s.drawCalls, triangles: s.triangles, geometries: r.renderer.info.memory.geometries, textures: r.renderer.info.memory.textures };
  })) });
  expect(errors).toEqual([]);
});

const naturalClimbs = [
  { name: 'Splitback switchbacks', kind: 'slate-ridge', width: 42, points: SPLITBACK_CLIMB },
  { name: 'Pale Table rim trail', kind: 'limestone-mesa', width: 31, points: PALE_TABLE_CLIMB },
  { name: 'Ember Teeth notch trail', kind: 'rust-crags', width: 29, points: EMBER_TEETH_CLIMB },
] as const;

test('Stillwater bell frames the lantern crossing and a Reedlight emerges at dusk', async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  if (info.project.name === 'phone-viewport') await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, `graphics=${info.project.name === 'phone-viewport' ? 'performance' : 'quality'}`, 45000);
  await waitForDebugHandles(page);
  await setup(page, -1, 3, 78.5, 85.5);
  const setClock = async (fraction: number) => page.evaluate(({ fraction, ticksPerSecond }) => {
    const state = (globalThis as any).__game.scene.getScene('world').state;
    state.tick = Math.floor(ticksPerSecond * state.gameBalance.raid.safePhaseSeconds * fraction);
  }, { fraction, ticksPerSecond: TICKS_PER_SECOND });
  const reedlightVisible = () => page.evaluate(() => (globalThis as any).__renderer3d.worldRoot
    .getObjectByName('stillwater.reedlight')?.visible);
  await setClock(.4);
  await expect.poll(reedlightVisible).toBe(false);
  await look(page, 'first-person', -22, 7);
  await page.screenshot({ path: info.outputPath('stillwater-bell-from-road.png') });
  await setClock(.86);
  await expect.poll(reedlightVisible).toBe(true);
  await walkTo(page, { x: 78.5, y: 81.5 });
  await look(page, 'first-person', -74, -17);
  await page.screenshot({ path: info.outputPath('stillwater-reedlight-at-dusk.png') });
  await walkTo(page, { x: 78.5, y: 76.8 });
  await setClock(1.01);
  await expect.poll(reedlightVisible).toBe(false);
  expect(errors).toEqual([]);
});

test('Old Cinder Quarry reads from the road and supports a lookout climb, reload and descent', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error' && /VALIDATE_STATUS|shader error/i.test(msg.text())) errors.push(msg.text()); });
  if (info.project.name === 'phone-viewport') await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, `graphics=${info.project.name === 'phone-viewport' ? 'performance' : 'quality'}`, 45000); await waitForDebugHandles(page);
  const q = cinderQuarryPlan(seed)!, target = quarryPoint(q, 16, 9), points = quarryClimb(q);
  await setup(page, -3, 0, q.road.x, q.road.y);
  await page.evaluate(() => { (globalThis as any).__game.scene.getScene('world').state.tick = 1800; });
  const yaw = Math.atan2(q.road.x - target.x, q.road.y - target.y) * 180 / Math.PI;
  await look(page, 'first-person', yaw, 5); await page.waitForTimeout(1000);
  await page.screenshot({ path: info.outputPath('quarry-from-road-first-person.png') });
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts'; (await import(/* @vite-ignore */ path)).firstPersonView.setThirdPerson(true);
  });
  await page.waitForTimeout(1000); await page.screenshot({ path: info.outputPath('quarry-from-road-third-person.png') });
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts'; (await import(/* @vite-ignore */ path)).firstPersonView.setThirdPerson(false);
  });
  for (const p of points.slice(1)) await walkTo(page, p);
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBe(4400);
  await look(page, 'overhead'); await page.waitForTimeout(1000);
  await page.screenshot({ path: info.outputPath('quarry-lookout-overhead.png') });
  await page.evaluate(async () => await (globalThis as any).__controller.flush());
  await reloadApp(page, 45000); await waitForDebugHandles(page);
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBe(4400);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts'; (await import(/* @vite-ignore */ path)).firstPersonView.setThirdPerson(true);
  });
  for (const p of [...points].reverse().slice(1)) await walkTo(page, p);
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBeLessThan(320);
  const budget = await page.evaluate(() => {
    const group = (globalThis as any).__renderer3d.worldRoot.getObjectByName('landmark.cinder-quarry');
    let meshes = 0, triangles = 0; group.traverse((o: any) => { if (o.isMesh) { meshes++; triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3; } });
    return { meshes, triangles, rock: !!group.getObjectByName('landmark.cinder-quarry.rock'), path: !!group.getObjectByName('landmark.cinder-quarry.approach') };
  });
  expect(budget.meshes).toBeLessThanOrEqual(4); expect(budget.triangles).toBeLessThan(20000);
  expect(budget.rock).toBe(true); expect(budget.path).toBe(true); expect(errors).toEqual([]);
});

test('regional highlands show distinct compositions and climb across the generated world', async ({ page }, info) => {
  test.setTimeout(300000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error' && /VALIDATE_STATUS|shader error/i.test(msg.text())) errors.push(msg.text()); });
  if (info.project.name === 'phone-viewport') await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, `graphics=${info.project.name === 'phone-viewport' ? 'performance' : 'quality'}`, 45000);
  await waitForDebugHandles(page);
  const examples = new Map<string, ReturnType<typeof describeArea>>();
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    const area = describeArea(seed, x, y); if (!hasRegionalHighlands(area)) continue;
    const plan = regionalHighlandPlan(seed, area);
    if (!examples.has(plan.family) || area.key === '-3,0') examples.set(plan.family, area);
  }
  // A particular world's mountain coordinates need not contain every family;
  // the multi-seed unit tour covers all four, and this save contains three.
  expect(examples.size).toBeGreaterThanOrEqual(3);
  for (const [family, area] of examples) {
    const plan = regionalHighlandPlan(seed, area), plot = plan.plots[0]!, points = regionalHighlandClimb(plot);
    const north = plot.y + plot.h + 15 > 153;
    await setup(page, area.x, area.y, plot.x + plot.w / 2, north ? plot.y - 15 : plot.y + plot.h + 15);
    await page.evaluate(async ({ north }) => {
      const path = '/src/three/firstPersonView.ts', view = (await import(/* @vite-ignore */ path)).firstPersonView;
      view.setThirdPerson(false); view.look.yawDegrees = north ? 180 : 0; view.look.pitchDegrees = 8;
      (globalThis as any).__game.scene.getScene('world').state.tick = 1800;
    }, { north });
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath(`regional-${family}-first-person.png`) });
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts', view = (await import(/* @vite-ignore */ path)).firstPersonView;
      view.setThirdPerson(true); view.setThirdPersonZoom(6);
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath(`regional-${family}-third-person.png`) });
    await setup(page, area.x, area.y, points[0]!.x, points[0]!.y);
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts'; (await import(/* @vite-ignore */ path)).firstPersonView.setThirdPerson(false);
      (globalThis as any).__game.scene.getScene('world').state.resourceNodes = [];
    });
    for (const p of points.slice(1)) await walkTo(page, p);
    await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBeGreaterThan(points.at(-1)!.height - 280);
    await look(page, 'overhead'); await page.waitForTimeout(1000);
    await page.screenshot({ path: info.outputPath(`regional-${family}-summit-overhead.png`) });
    // Regional saves retain the chosen seed, scale, orientation and footing.
    await page.evaluate(async () => await (globalThis as any).__controller.flush());
    await reloadApp(page, 45000); await waitForDebugHandles(page);
    await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBeGreaterThan(points.at(-1)!.height - 280);
  }
  expect(errors).toEqual([]);
});
for (const climb of naturalClimbs) test(`${climb.name} climbs with real walking, retains summit footing through reload and descends`, async ({ page }, info) => {
  test.setTimeout(180000);
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const area = describeArea(seed, 0, -3), bluff = wildernessBluffs(seed, area).find(b => b.formation === climb.kind)!;
  const scale = bluff.w / climb.width;
  const pointAt = (p: { readonly x: number; readonly y: number }) => ({ x: bluff.x + p.x * scale, y: bluff.y + p.y * scale });
  const start = pointAt(climb.points[0]);
  await setup(page, 0, -3, start.x, start.y + 1);
  await page.evaluate(() => { (globalThis as any).__game.scene.getScene('world').state.resourceNodes = []; });

  for (const p of climb.points) await walkTo(page, pointAt(p));
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBeGreaterThanOrEqual(climb.points.at(-1)!.height - 100);
  await look(page, 'first-person', 180, -15);
  await page.screenshot({ path: info.outputPath(`${climb.kind}-summit-trail.png`) });
  await page.evaluate(async () => await (globalThis as any).__controller.flush());
  await reloadApp(page, 45000); await waitForDebugHandles(page);
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBeGreaterThanOrEqual(climb.points.at(-1)!.height - 100);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.setThirdPerson(true);
  });
  for (const p of [...climb.points].reverse().slice(1)) {
    await walkTo(page, pointAt(p));
    const clearance = await page.evaluate(async () => {
      const platformsPath = '/src/content/wildernessLandforms.ts', elevationPath = '/src/content/templeElevation.ts';
      const { wildernessPlatforms } = await import(/* @vite-ignore */ platformsPath);
      const { platformContains, platformTopAt } = await import(/* @vite-ignore */ elevationPath);
      const r = (globalThis as any).__renderer3d, state = (globalThis as any).__game.scene.getScene('world').state;
      const camera = r.firstPersonCamera.position;
      const floor = Math.max(0, ...wildernessPlatforms(state.seed, state.currentArea)
        .filter((p: any) => platformContains(p, camera.x, camera.z)).map((p: any) => platformTopAt(p, camera.x, camera.z)));
      return camera.y - r.terrainRelief.heightAt(camera.x, camera.z) - floor / 1000;
    });
    expect(clearance).toBeGreaterThanOrEqual(-.05);
  }
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBeLessThan(350);
});
