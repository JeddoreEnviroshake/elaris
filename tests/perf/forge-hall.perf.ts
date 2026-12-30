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
// Captured with the scanned foundry, shutters and cooling lanes in Performance
// mode. Before this pass the same 64 views drew 490,958–516,834 triangles.
const baseline = {
  'forge-hall': [[169, 125974, 189, 136674], [119, 119396, 132, 129864]],
  'ash-gate': [[193, 127446, 209, 138070], [104, 117826, 118, 128462]],
  'ash-walk': [[185, 126932, 205, 137838], [131, 120908, 146, 131660]],
  'slits': [[55, 113712, 82, 125782], [35, 110092, 46, 120424]],
  'mural': [[110, 121162, 138, 132830], [69, 115938, 80, 126270]],
  'chain': [[118, 121780, 135, 132412], [74, 116376, 90, 126942]],
  'window': [[60, 114932, 76, 125624], [33, 110264, 47, 120632]],
  'two-seals': [[104, 117790, 117, 128262], [63, 115344, 75, 125812]],
  'channels': [[122, 121364, 133, 131696], [97, 117744, 112, 128384]],
  'block': [[58, 114074, 72, 124700], [43, 110696, 58, 121962]],
  'forge-floor': [[82, 115582, 100, 126602], [69, 114890, 87, 126038]],
  'antechamber': [[62, 114690, 75, 125034], [49, 113800, 62, 124144]],
  'colossus': [[40, 113122, 56, 123906], [38, 112866, 53, 123612]],
  'updraft': [[23, 109838, 37, 120514], [23, 109838, 38, 122062]],
  'long-flue': [[55, 111886, 69, 122510], [36, 110492, 51, 120978]],
  'exit-moat': [[100, 118328, 116, 129162], [35, 110170, 51, 121066]],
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
  state.elementalTemples.temples.earth.rewardClaimed = true;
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
    // A moving mesh can leave the frustum between samples (notably at
    // the Updraft). Enforce ceilings without requiring invisible draws.
    const limits = baseline[stop.name][viewport]!;
    expect(counts).toHaveLength(limits.length);
    counts.forEach((count, index) => {
      expect(count, stop.name).toBeGreaterThan(0);
      expect(count, stop.name).toBeLessThanOrEqual(limits[index]!);
    });
  }
  expect(errors).toEqual([]);
});
