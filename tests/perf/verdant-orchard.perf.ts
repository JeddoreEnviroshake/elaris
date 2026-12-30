import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('Sunwheel Orchard and grain trail', async ({ page }, info) => {
  const dir = 'tmp/verdant-route/' + (process.env.PASS ?? 'orchard') + '/' + info.project.name;
  mkdirSync(dir, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  for (const seed of [924273,731,42]) {
    const shots = await page.evaluate(async seed => {
      const { createInitialState } = await import('/src/simulation/state.ts' as string);
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const g = globalThis as any, world = g.__game.scene.getScene('world'), renderer = g.__renderer3d;
      Object.assign(world.state, createInitialState(seed));
      enterWorldArea(world.state, 1, 0);
      const shots: Record<string,string> = {};
      for (const [name,x,z,yaw,pitch] of [['road', 89,85,292,-6], ['trail',97,82,332,-10], ['calendar',101,74,330,-10], ['return',104,69,105,-6]] as const) {
        Object.assign(world.state.player, {x:x*16,y:z*16});
        world.gridMovement.lastSafe = null;
        world.snapRenderPoseToState();
        view.setRequested('first-person');
        view.setThirdPerson(name === 'return');
        view.look.yawDegrees = yaw;
        view.look.pitchDegrees = pitch;
        if (name === 'road') {
          renderer.rebuildWorld();
          await Promise.all(renderer.world.settlementReady);
        }
        for(let i=0;i<45;i++) await new Promise(requestAnimationFrame);
        const finish = renderer.finish, render = finish.render, own = Object.hasOwn(finish,'render');
        shots[name] = await new Promise<string>(resolve => {
          finish.render = function (...args: unknown[]) {
            if (own) finish.render = render; else delete finish.render;
            render.apply(this,args);
            resolve(renderer.renderer.domElement.toDataURL('image/png'));
          };
        });
      }
      return shots;
    },seed);
    for(const [name,png] of Object.entries(shots)) writeFileSync(dir+'/'+seed+'-'+name+'.png',Buffer.from(png.split(',')[1]!, 'base64'));
  }
  expect(errors).toEqual([]);
});
