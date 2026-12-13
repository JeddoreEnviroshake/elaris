import { expect, test } from '@playwright/test';
import { createOpeningChapter } from '../../src/content/onboarding';
import { templeDefinition } from '../../src/content/temples';
import { enterWorldArea } from '../../src/simulation/areas';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { createInitialState } from '../../src/simulation/state';
import { enterTemple } from '../../src/simulation/temples';
import { openApp, waitForDebugHandles } from '../e2e/app';

type Level = 'high' | 'mid' | 'low';
const baseline = {
  porch: [[169, 508272, 169, 508548], [102, 505506, 100, 505670]],
  'narthex-high': [[54, 501800, 66, 502576], [16, 500044, 26, 500684]],
  'narthex-low': [[53, 501788, 65, 502564], [15, 500032, 25, 500672]],
  cloister: [[122, 506848, 139, 507932], [79, 504250, 86, 504738]],
  cisterns: [[48, 501392, 55, 501880], [26, 500324, 33, 500812]],
  'float-sunk': [[60, 502894, 75, 503738], [29, 500680, 39, 501204]],
  'float-raised': [[61, 502896, 76, 503740], [30, 500682, 40, 501206]],
  'long-reach': [[91, 504456, 99, 505100], [64, 503484, 72, 503984]],
  eddies: [[39, 500888, 46, 501376], [26, 500498, 36, 501036]],
  braziers: [[70, 504104, 86, 505022], [41, 501736, 49, 502224]],
  'fog-crypt': [[42, 502018, 54, 502682], [22, 500436, 35, 501184]],
  'drowned-nave': [[102, 505720, 111, 506246], [54, 502370, 63, 502882]],
  antechamber: [[111, 505118, 124, 505986], [75, 503294, 84, 503918]],
  'serpent-flooded': [[45, 502584, 54, 503096], [35, 501612, 42, 502100]],
  'serpent-drained': [[45, 502584, 54, 503096], [35, 501612, 42, 502100]],
  'pressure-bell': [[18, 500826, 26, 501470], [15, 500746, 23, 501362]],
  'crushing-current': [[40, 501186, 51, 502014], [14, 499884, 22, 500372]],
};
const stops: { name: keyof typeof baseline; x: number; z: number; yaw: number; valve?: readonly [string, Level] }[] = [
  { name: 'porch', x: 80, z: 150, yaw: 0 },
  { name: 'narthex-high', x: 75, z: 139, yaw: 90 },
  { name: 'narthex-low', x: 75, z: 139, yaw: 90, valve: ['n-valve', 'low'] },
  { name: 'cloister', x: 80, z: 116, yaw: 0 },
  { name: 'cisterns', x: 50, z: 108, yaw: 90 },
  { name: 'float-sunk', x: 27, z: 89, yaw: 0 },
  { name: 'float-raised', x: 27, z: 89, yaw: 0, valve: ['f-valve', 'high'] },
  { name: 'long-reach', x: 127, z: 105, yaw: 0 },
  { name: 'eddies', x: 140, z: 29, yaw: -90 },
  { name: 'braziers', x: 67, z: 80, yaw: 0 },
  { name: 'fog-crypt', x: 67, z: 60, yaw: 0, valve: ['k-valve', 'low'] },
  { name: 'drowned-nave', x: 85, z: 87, yaw: 0 },
  { name: 'antechamber', x: 108, z: 73, yaw: 90 },
  { name: 'serpent-flooded', x: 102, z: 46, yaw: 0 },
  { name: 'serpent-drained', x: 102, z: 46, yaw: 0, valve: ['a-sluice', 'low'] },
  { name: 'pressure-bell', x: 103, z: 6, yaw: 15 },
  { name: 'crushing-current', x: 92, z: 4, yaw: 90 },
];

test('Water Temple keeps its Performance mode rendering budget', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /THREE\.WebGLProgram|shader error/i.test(message.text())) errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, 'graphics=performance', 60_000);
  await waitForDebugHandles(page);

  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(733, true);
  enterWorldArea(state, -3, 3);
  unlockMagic(state, 'fireball');
  unlockMagic(state, 'levitation');
  state.elementalTemples.temples.water.gateOpen = true;
  const door = templeDefinition('water').door;
  state.player.x = (door.tileX + .5) * 16;
  state.player.y = (door.tileY + 1.5) * 16;
  expect(enterTemple(state, 'water').ok).toBe(true);
  state.claimedQuestRewardIds = [...state.completedQuestIds];
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, state);
  await expect(page.locator('body')).toContainText('The Flooded Porch');
  await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);

  // All water states sample the same texture. Currents and the boss carry their
  // paint on existing meshes as well.
  expect(await page.evaluate(() => {
    const scene = (globalThis as any).__renderer3d.scene;
    const maps = new Set();
    const water = scene.getObjectByName('temple.water');
    water.traverse((child: any) => {
      if (child.name === 'water' || child.name === 'temple.water.deep') maps.add(child.material.map);
    });
    return {
      waterMaps: [...maps].map((map: any) => map?.name),
      currentMap: scene.getObjectByName('temple.part.current.c-up').children[0].material.map?.name,
      serpentMap: scene.getObjectByName('segment-0').material.map?.name,
    };
  })).toEqual({ waterMaps: ['water-temple.ripples'], currentMap: 'water-temple.current', serpentMap: 'water-temple.serpent-scales' });

  const viewport = info.project.name === 'desktop' ? 0 : 1;
  for (const stop of stops) {
    const counts: number[] = [];
    for (const thirdPerson of [false, true]) {
      const stats = await page.evaluate(async ({ stop, thirdPerson }) => {
        const scene = (globalThis as any).__game.scene.getScene('world');
        Object.assign(scene.state.player, { x: (stop.x + .5) * 16, y: (stop.z + .5) * 16 });
        const instance = scene.state.templeInstance;
        if (stop.valve) {
          const [id, level] = stop.valve;
          Object.assign(instance.parts[id], { level, resetAtTick: scene.state.tick + 3600 });
        }
        // Sample the serpent in the basin, away from the frustum edges. Pin its
        // pose and next attacks for a reproducible budget, including the gill.
        if (stop.name.startsWith('serpent-')) {
          const boss = instance.boss;
          Object.assign(boss, {
            x: 102.5 * 16, y: 37.5 * 16, awake: true, phase: stop.valve ? 'stranded' : 'submerged',
            wounds: stop.valve ? 1 : 0, gillOpen: !!stop.valve, jets: [], thrashAtTick: null,
            nextJetTick: scene.state.tick + 3600, nextThrashTick: scene.state.tick + 3600,
          });
          (globalThis as any).__renderer3d.scene.getObjectByName('temple.boss.tide-serpent').userData.trail = [];
        }
        scene.gridMovement.lastSafe = null;
        scene.snapRenderPoseToState();
        const path = '/src/three/firstPersonView.ts';
        const { firstPersonView } = await import(/* @vite-ignore */ path);
        firstPersonView.setRequested('first-person');
        firstPersonView.setThirdPerson(thirdPerson);
        const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        await frame();
        await frame();
        firstPersonView.look.yawDegrees = stop.yaw;
        firstPersonView.look.pitchDegrees = thirdPerson ? -18 : -23;
        for (let i = 0; i < 12; i++) await frame();
        const { graphicsMode, drawCalls, triangles } = (globalThis as any).__renderer3d.getSnapshot();
        const { x, y } = scene.state.player;
        return { graphicsMode, drawCalls, triangles, tile: [Math.floor(x / 16), Math.floor(y / 16)] };
      }, { stop, thirdPerson });
      expect(stats.graphicsMode).toBe('performance');
      expect(stats.tile, stop.name).toEqual([stop.x, stop.z]);
      counts.push(stats.drawCalls, stats.triangles);
      if (thirdPerson) {
        await page.screenshot({
          path: `tmp/water-temple-art/after/${info.project.name}/${stop.name}.png`,
          style: '[data-quest-celebration], [data-camera-zoom-readout] { display: none !important; }',
        });
      }
    }
    expect(counts, stop.name).toEqual(baseline[stop.name][viewport]);
  }
  expect(errors).toEqual([]);
});
