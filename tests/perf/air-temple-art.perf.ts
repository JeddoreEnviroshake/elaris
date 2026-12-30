import { expect, test } from '@playwright/test';
import { createOpeningChapter } from '../../src/content/onboarding';
import { templeDefinition, type StormSovereignPhase } from '../../src/content/temples';
import { enterWorldArea } from '../../src/simulation/areas';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { createInitialState } from '../../src/simulation/state';
import { enterTemple } from '../../src/simulation/temples';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Grey-version draw calls and triangles for first person, then third person.
const baseline = {
  'storm-gate': [[207, 469746, 205, 469806], [106, 464436, 123, 465456]],
  'storm-stair': [[187, 468780, 190, 469084], [133, 466026, 140, 466674]],
  'hollow-spire': [[187, 469376, 197, 469966], [138, 466192, 146, 466744]],
  'gust-bridge': [[37, 460936, 51, 461688], [23, 460464, 30, 460952]],
  'chime-platforms': [[175, 467802, 185, 468340], [101, 463638, 111, 464162]],
  'storm-gap': [[19, 460578, 30, 461422], [18, 460514, 25, 461002]],
  'eye-seal': [[93, 463844, 108, 465004], [27, 460740, 34, 461228]],
  'hall-of-four': [[128, 465196, 140, 466066], [116, 464564, 123, 465052]],
  'earth-socket': [[121, 464784, 134, 465594], [74, 463034, 93, 464300]],
  'fire-socket': [[120, 464932, 132, 465596], [97, 464014, 113, 464918]],
  'water-socket': [[128, 465196, 138, 466028], [105, 464118, 121, 465198]],
  'air-socket': [[118, 464932, 126, 465432], [90, 463894, 101, 464444]],
  antechamber: [[97, 463820, 111, 464696], [82, 463488, 92, 464012]],
  'sovereign-storm': [[89, 463292, 99, 464032], [63, 462388, 81, 463750]],
  'sovereign-islands': [[85, 461738, 101, 462486], [57, 460904, 67, 461428]],
  'sovereign-fog': [[90, 463304, 98, 463804], [64, 462400, 80, 463586]],
  'sovereign-stuck': [[77, 463092, 96, 463780], [58, 462328, 70, 463028]],
  'storm-crown': [[26, 460936, 46, 461724], [24, 460840, 33, 461424]],
  'crown-wind': [[36, 460376, 54, 461430], [30, 460206, 38, 460706]],
  'return-column': [[92, 465166, 105, 466106], [36, 462196, 46, 462734]],
};
interface Stop { name: keyof typeof baseline; x: number; z: number; yaw: number; phase?: StormSovereignPhase }
const stops: readonly Stop[] = [
  { name: 'storm-gate', x: 80, z: 150, yaw: 22 },
  { name: 'storm-stair', x: 80, z: 143, yaw: 0 },
  { name: 'hollow-spire', x: 80, z: 112, yaw: 0 },
  { name: 'gust-bridge', x: 54, z: 106, yaw: 90 },
  { name: 'chime-platforms', x: 6, z: 78, yaw: -38 },
  { name: 'storm-gap', x: 106, z: 106, yaw: -90 },
  { name: 'eye-seal', x: 132, z: 76, yaw: 0 },
  { name: 'hall-of-four', x: 80, z: 80, yaw: 0 },
  { name: 'earth-socket', x: 63, z: 74, yaw: 0 },
  { name: 'fire-socket', x: 75, z: 72, yaw: 0 },
  { name: 'water-socket', x: 85, z: 75, yaw: 0 },
  { name: 'air-socket', x: 96, z: 74, yaw: 0 },
  { name: 'antechamber', x: 80, z: 52, yaw: 0 },
  { name: 'sovereign-storm', x: 80, z: 41, yaw: 0, phase: 'storm' },
  { name: 'sovereign-islands', x: 79, z: 32, yaw: 78, phase: 'islands' },
  { name: 'sovereign-fog', x: 80, z: 40, yaw: 0, phase: 'fog' },
  { name: 'sovereign-stuck', x: 80, z: 36, yaw: 0, phase: 'stuck' },
  { name: 'storm-crown', x: 80, z: 8, yaw: 0, phase: 'defeated' },
  { name: 'crown-wind', x: 93, z: 5, yaw: -90 },
  { name: 'return-column', x: 111, z: 42, yaw: 180 },
];

test('Air Temple keeps its Performance mode rendering budget', async ({ page }, info) => {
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
  enterWorldArea(state, 3, -3);
  unlockMagic(state, 'fireball');
  unlockMagic(state, 'levitation');
  unlockMagic(state, 'shield');
  const door = templeDefinition('air').door;
  state.player.x = (door.tileX + .5) * 16;
  state.player.y = (door.tileY + 1.5) * 16;
  state.magicShieldUntilTick = state.tick + 300;
  expect(enterTemple(state, 'air').ok).toBe(true);
  state.magicShieldUntilTick = 0;
  state.claimedQuestRewardIds = [...state.completedQuestIds];
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, state);
  await expect(page.locator('body')).toContainText('The Storm Gate');
  await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);

  expect(await page.evaluate(() => {
    const scene = (globalThis as any).__renderer3d.scene;
    const water = scene.getObjectByName('temple.water');
    const clouds = water.children.filter((mesh: any) => mesh.name === 'temple.water.deep');
    return {
      chasmMaps: [...new Set(clouds.map((mesh: any) => mesh.material.map))].map((map: any) => map?.name),
      sluice: water.getObjectByName('temple.water.socket-passage').getObjectByName('water').material.map?.name,
      gust: scene.getObjectByName('temple.part.wind-vent.w-west').children[0].material.map?.name,
      wall: scene.getObjectByName('temple.part.wind-wall.gw-1').getObjectByName('sheet').material.map?.name,
      boss: scene.getObjectByName('temple.boss.storm-sovereign').getObjectByName('core').material.map?.name,
    };
  })).toEqual({
    chasmMaps: ['air-temple.cloud-banks'], sluice: 'water-temple.ripples', gust: 'air-temple.gust',
    wall: 'air-temple.wind-wall', boss: 'air-temple.sovereign-metal',
  });

  const viewport = info.project.name === 'desktop' ? 0 : 1;
  for (const stop of stops) {
    const counts: number[] = [];
    for (const thirdPerson of [false, true]) {
      const stats = await page.evaluate(async ({ stop, thirdPerson }) => {
        const scene = (globalThis as any).__game.scene.getScene('world');
        Object.assign(scene.state.player, { x: (stop.x + .5) * 16, y: (stop.z + .5) * 16 });
        if (stop.phase) {
          const end = scene.state.tick + 3600;
          Object.assign(scene.state.templeInstance.boss, {
            x: 80.5 * 16, y: 30.5 * 16, awake: true, phase: stop.phase,
            nextStrikeTick: end, stuckUntilTick: end, strikes: [], anchors: [true, false, false],
          });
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
      if (stop.phase === 'islands') await expect(page.locator('body')).not.toContainText('The crust melts back into lava.');
      counts.push(stats.drawCalls, stats.triangles);
      if (thirdPerson) {
        await page.screenshot({
          path: `tmp/air-temple-art/after/${info.project.name}/${stop.name}.png`,
          style: '[data-quest-celebration], [data-camera-zoom-readout] { display: none !important; }',
        });
      }
    }
    expect(counts, stop.name).toEqual(baseline[stop.name][viewport]);
  }
  expect(errors).toEqual([]);
});
