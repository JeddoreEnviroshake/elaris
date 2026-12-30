import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('Verdant mill sightlines', async ({ page }, info) => {
  const out = 'tmp/verdant-route/v3/' + info.project.name;
  mkdirSync(out, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const { pictures, sites } = await page.evaluate(async () => {
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
    const { millOptions, blockout } = await import('/tests/perf/verdantBlockout.ts' as string);
    const g = globalThis as any, world = g.__game.scene.getScene('world'), renderer = g.__renderer3d;
    graphicsSettings.set('quality');
    enterWorldArea(world.state, 1, 0);
    world.state.currentArea.verdantMill = null; // isolate the two survey silhouettes
    view.setRequested('first-person');
    view.setThirdPerson(false);
    function pose(x: number, yaw: number) {
      Object.assign(world.state.player, { x: x * 16, y: 85 * 16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      view.look.yawDegrees = yaw;
      view.look.pitchDegrees = 5;
    }
    pose(1, 270);
    renderer.rebuildWorld();
    await new Promise(resolve => setTimeout(resolve, 2500));
    const plots = millOptions(world.state.seed, world.state);
    const shots: Record<string, string> = {};
    for (const side of ['north', 'south']) {
      const plot = plots[side];
      if (!plot) throw Error('No default plot ' + side);
      const model = blockout(plot);
      renderer.worldRoot.add(model);
      for (const [name, x, yaw] of [['east', 1, 270], ['west', 48, 90], ['front', plot.x, side === 'north' ? 0 : 180]] as const) {
        pose(x, yaw);
        for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame);
        const finish = renderer.finish, render = finish.render, own = Object.hasOwn(finish, 'render');
        shots[side + '-' + name] = await new Promise<string>(resolve => {
          finish.render = function (...args: unknown[]) {
            if (own) finish.render = render; else delete finish.render;
            render.apply(this, args);
            resolve(renderer.renderer.domElement.toDataURL('image/png'));
          };
        });
      }
      model.removeFromParent();
      model.traverse((o: any) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    }
    return { pictures: shots, sites: plots };
  });
  console.log(info.project.name, sites);
  for (const [name, url] of Object.entries(pictures)) {
    writeFileSync(out + '/' + name + '.png', Buffer.from(url.split(',')[1]!, 'base64'));
  }
  expect(errors).toEqual([]);
});
