import { expect, test } from '@playwright/test';
import { FIRE_TEMPLE_LAYOUT } from '../../src/content/fireTemple';
import { createOpeningChapter } from '../../src/content/onboarding';
import { templeDefinition } from '../../src/content/temples';
import { enterWorldArea } from '../../src/simulation/areas';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { createInitialState } from '../../src/simulation/state';
import { enterTemple } from '../../src/simulation/temples';
import { openApp, waitForDebugHandles } from '../e2e/app';

const stops = [
  { name: 'forge-hall', x: 80, z: 113, yaw: 0 },
  { name: 'ash-gate', x: 80, z: 144, yaw: -22 },
  { name: 'ash-walk', x: 80, z: 126, yaw: 0 },
  { name: 'slits', x: 49, z: 106, yaw: 90 },
  { name: 'mural', x: 48, z: 94, yaw: 25 },
  { name: 'chain', x: 49, z: 80, yaw: 0 },
  { name: 'window', x: 110, z: 110, yaw: -42 },
  { name: 'two-seals', x: 111, z: 92, yaw: 0 },
  { name: 'channels', x: 68, z: 81, yaw: 0 },
  { name: 'block', x: 64, z: 52, yaw: 0 },
  { name: 'forge-floor', x: 85, z: 69, yaw: 0 },
  { name: 'antechamber', x: 89, z: 51, yaw: 0 },
  { name: 'colossus', x: 89, z: 40, yaw: 0 },
  { name: 'updraft', x: 89, z: 14, yaw: 0 },
  { name: 'long-flue', x: 122, z: 85, yaw: 180 },
  { name: 'exit-moat', x: 97, z: 138, yaw: 90 },
] as const;

// First-person calls and triangles, then third-person calls and triangles.
// Captured in Performance mode with the Forge Hall material pass only.
const baseline = {
  'forge-hall': [[129, 446474, 144, 447754], [96, 439416, 103, 439904]],
  'ash-gate': [[154, 448262, 166, 448700], [92, 439866, 99, 439684]],
  'ash-walk': [[154, 448594, 166, 449258], [96, 439416, 103, 439904]],
  slits: [[27, 434088, 42, 435864], [20, 433620, 31, 434388]],
  mural: [[65, 442376, 87, 443974], [33, 439086, 46, 440066]],
  chain: [[72, 443070, 94, 444272], [29, 438128, 45, 439132]],
  window: [[38, 435312, 49, 436146], [24, 434064, 31, 434552]],
  'two-seals': [[86, 439180, 99, 440108], [43, 436240, 52, 436896]],
  channels: [[91, 440480, 100, 442120], [66, 437342, 77, 438114]],
  block: [[44, 436156, 57, 437332], [31, 434298, 38, 434786]],
  'forge-floor': [[73, 438212, 84, 438972], [46, 436424, 57, 437218]],
  antechamber: [[41, 436618, 52, 437402], [35, 435868, 44, 436368]],
  colossus: [[26, 434966, 37, 436038], [26, 434966, 33, 435454]],
  updraft: [[14, 433822, 23, 434450], [14, 433822, 23, 434450]],
  'long-flue': [[38, 435108, 49, 435766], [17, 433412, 27, 434196]],
  'exit-moat': [[76, 442552, 83, 443040], [23, 433756, 33, 434588]],
};

test('Fire Temple keeps its Performance mode rendering budget', async ({ page }, info) => {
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
  enterWorldArea(state, -3, -3);
  unlockMagic(state, 'fireball');
  state.elementalTemples.temples.fire.gateOpen = true;
  const door = templeDefinition('fire').door;
  state.player.x = (door.tileX + .5) * 16;
  state.player.y = (door.tileY + 1.5) * 16;
  expect(enterTemple(state, 'fire').ok).toBe(true);
  Object.assign(state.player, { x: 80.5 * 16, y: 113.5 * 16, facing: 'up' });
  state.claimedQuestRewardIds = [...state.completedQuestIds];
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, state);
  await expect(page.locator('body')).toContainText('The Forge Hall');
  await page.waitForFunction(() => !(globalThis as any).__game.scene.getScene('world').transitioningArea);

  expect(await page.evaluate(() => {
    const shell = (globalThis as any).__renderer3d.scene.getObjectByName('temple.shell');
    const lava = shell.children.filter((mesh: any) => mesh.name === 'temple.lava');
    return {
      textured: lava.filter((mesh: any) => mesh.material.map?.name.startsWith('fire-temple.lava-')).length,
      maps: new Set(lava.map((mesh: any) => mesh.material.map)).size,
    };
  })).toEqual({ textured: FIRE_TEMPLE_LAYOUT.lava!.length, maps: 2 });

  const viewport = info.project.name === 'desktop' ? 0 : 1;
  for (const stop of stops) {
    const counts: number[] = [];
    for (const thirdPerson of [false, true]) {
      const stats = await page.evaluate(async ({ stop, thirdPerson }) => {
        const scene = (globalThis as any).__game.scene.getScene('world');
        Object.assign(scene.state.player, { x: (stop.x + .5) * 16, y: (stop.z + .5) * 16 });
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
          path: `tmp/fire-temple-art/after/${info.project.name}/${stop.name}.png`,
          style: '[data-quest-celebration], [data-camera-zoom-readout] { display: none !important; }',
        });
      }
    }
    expect(counts, stop.name).toEqual(baseline[stop.name][viewport]);
  }
  expect(errors).toEqual([]);
});
