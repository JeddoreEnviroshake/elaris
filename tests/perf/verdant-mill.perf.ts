import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

for (const missing of [false, true]) test('Verdant mill ' + (missing ? 'fallback' : 'model'), async ({ page }, info) => {
  const out = 'tmp/verdant-route/mill/' + info.project.name;
  mkdirSync(out, { recursive: true });
  let requests = 0;
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(m.text())) errors.push(m.text()); });
  page.on('request', r => { if (r.url().endsWith('verdant-windmill.glb')) requests++; });
  if (missing) await page.route('**/verdant-windmill.glb', r => r.abort());
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  expect(requests, 'no mill download for starting Elaris').toBe(0);
  const preview = await page.evaluate(() => {
    const g = globalThis as any;
    const mill = g.__renderer3d.worldRoot.getObjectByName('landmark.verdant-windmill');
    return { pos: mill?.position.toArray(), visited: !!g.__game.scene.getScene('world').state.visitedAreas['1,0'] };
  });
  expect(preview).toEqual({ pos: [32.5, 0, 76.5], visited: false });
  for (const shot of missing ? ['fallback'] : ['entrance', 'near', 'third', 'night', 'corner']) {
    const result = await page.evaluate(async shot => {
      const g = globalThis as any, world = g.__game.scene.getScene('world'), renderer = g.__renderer3d;
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
      const state = world.state;
      if (shot === 'night') {
        const { startDangerPhaseNow, survivalSchedule } = await import('/src/simulation/survivalCycle.ts' as string);
        const { createOpeningThreat } = await import('/src/content/onboarding.ts' as string);
        state.onboarding.firstThreat = createOpeningThreat('ordinary');
        for (let i = 0; i < 6; i++) {
          startDangerPhaseNow(state);
          const now = survivalSchedule(state);
          if (now.phase === 'danger' && now.threat === 'raid') break;
          if (now.phase === 'danger') state.tick += now.dangerDurationTicks;
        }
      }
      graphicsSettings.set('quality');
      const rebuild = state.currentArea.key !== '1,0';
      enterWorldArea(state, 1, 0);
      const plot = state.currentArea.verdantMill;
      const [x, z, yaw, pitch] = shot === 'entrance' ? [1, 85, 270, 5] as const :
        shot === 'corner' ? [2, 2, 50, 3] as const : [23, 88, 320, 18] as const;
      view.setRequested('first-person');
      view.setThirdPerson(shot === 'third');
      Object.assign(state.player, { x: x * 16, y: z * 16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      view.look.yawDegrees = yaw;
      view.look.pitchDegrees = pitch;
      if (rebuild) renderer.rebuildWorld();
      await Promise.all(renderer.world.settlementReady);
      for (let i = 0; i < 55; i++) await new Promise(requestAnimationFrame);
      const root = renderer.worldRoot.getObjectByName('landmark.verdant-windmill');
      const finish = renderer.finish, original = finish.render, own = Object.hasOwn(finish, 'render');
      const png = await new Promise<string>(resolve => {
        finish.render = function (...args: unknown[]) {
          if (own) finish.render = original; else delete finish.render;
          original.apply(this, args);
          resolve(renderer.renderer.domElement.toDataURL('image/png'));
        };
      });
      return { pos: root.position.toArray(), plot, png,
        part: root.isLOD ? root.levels[root.getCurrentLevel()].object.name : 'fallback' };
    }, shot);
    expect(result.pos).toEqual(preview.pos);
    expect(result.pos).toEqual([result.plot.tileX + .5, 0, result.plot.tileY + .5]);
    expect(result.part).toBe(missing ? 'fallback' : shot === 'corner' ? '' : shot === 'entrance' ? 'mill-far' : 'mill');
    writeFileSync(out + '/' + shot + '.png', Buffer.from(result.png.split(',')[1]!, 'base64'));
  }
  if (!missing) expect(requests).toBe(1);
  expect(errors).toEqual([]);
});
