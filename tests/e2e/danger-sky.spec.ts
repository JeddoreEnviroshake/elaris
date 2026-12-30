import { expect, test } from '@playwright/test';
import type * as THREE from 'three';
import type { GameState } from '../../src/simulation/state';
import { openApp, waitForDebugHandles } from './app';

type Debug = {
  __game: { scene: { getScene(key: string): { state: GameState; gridMovement: { lastSafe: unknown }; snapRenderPoseToState(): void } } };
  __renderer3d: {
    dangerOverlay: HTMLDivElement;
    woodlandSky: { mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> };
  };
};

test('danger skies respect shelter and clear exposure tint in both views', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(message.text())) errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);
  await waitForDebugHandles(page);
  for (const thirdPerson of [false, true]) {
    await page.evaluate(async third => {
      const path = '/src/three/firstPersonView.ts';
      const { firstPersonView } = await import(path);
      firstPersonView.setRequested('first-person');
      firstPersonView.setThirdPerson(third);
    }, thirdPerson);
    for (const [slot, threat] of ['fog', 'raid', 'storm'].entries()) {
      await page.evaluate(async ({ slot }) => {
        const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
        const path = '/src/simulation/survivalCycle.ts';
        const { dangerThreatFor, dangerPhaseTicks } = await import(path);
        const state = scene.state;
        if (state.onboarding.firstThreat) state.onboarding.firstThreat.mode = 'ordinary';
        let tick = 0;
        let cycle = 0;
        const wanted = ['fog', 'raid', 'storm'][slot];
        while (dangerThreatFor(cycle) !== wanted) {
          tick += state.gameBalance.raid.safePhaseSeconds * 60 + dangerPhaseTicks(state.gameBalance.raid, cycle++);
        }
        state.tick = tick + state.gameBalance.raid.safePhaseSeconds * 60 + 120;
        state.player.hp = state.player.maxHp = 100_000;
        // Stand on the south bank, clear of the water temple lake.
        state.player.x = 24 * 16 + 8; state.player.y = 43 * 16 + 8;
        scene.gridMovement.lastSafe = null;
        scene.snapRenderPoseToState();
      }, { slot });
      await expect.poll(() => page.evaluate(() => Number((globalThis as unknown as Debug).__renderer3d.dangerOverlay.style.opacity))).toBeGreaterThan(.9);
      await expect.poll(() => page.evaluate(({ slot }) => {
        const sky = (globalThis as unknown as Debug).__renderer3d.woodlandSky.mesh;
        return sky.material.uniforms.eventMix!.value.getComponent(slot);
      }, { slot })).toBe(1);
      await page.screenshot({ path: testInfo.outputPath(`${thirdPerson ? 'third-person' : 'first-person'}-${threat}-exposed.png`) });
      await page.evaluate(() => {
        const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
        scene.state.player.x = 80 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
        scene.gridMovement.lastSafe = null;
        scene.snapRenderPoseToState();
      });
      await expect.poll(() => page.evaluate(() => Number((globalThis as unknown as Debug).__renderer3d.dangerOverlay.style.opacity))).toBe(0);
      const sky = await page.evaluate(({ slot }) => {
        const sky = (globalThis as unknown as Debug).__renderer3d.woodlandSky.mesh;
        return { visible: sky.visible, event: sky.material.uniforms.eventMix!.value.getComponent(slot), time: sky.material.uniforms.time!.value };
      }, { slot });
      // Shelter clears the tint, never the sky: the Whiteout covers the whole
      // globe, so purified air still looks out on white, like a raid or a storm.
      expect(sky).toEqual({ visible: true, event: 1, time: 0 });
    }
  }
  expect(errors).toEqual([]);
});
