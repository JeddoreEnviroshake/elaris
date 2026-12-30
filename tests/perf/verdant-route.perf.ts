import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { DEFAULT_WORLD_SEED } from '../../src/config/platform';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Repeat a fixed camera path, independent of machine speed. Actual collision is
// tested separately in verdantRoute.test.ts. PASS labels separate builds.
test('Verdant west road and farm return', async ({ page }, info) => {
  test.setTimeout(600_000);
  const dir = `tmp/verdant-route/${process.env.PASS ?? 'current'}/${info.project.name}`;
  mkdirSync(dir, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const cdp = await page.context().newCDPSession(page);
  const seed = await page.evaluate(async () => {
    const g = globalThis as any, world = g.__game.scene.getScene('world');
    return world.state.seed;
  });
  expect(seed).toBe(DEFAULT_WORLD_SEED);
  const pairs = Number(process.env.VERDANT_PAIRS ?? 3);
  const rate = Number(process.env.VERDANT_ROUTE_RATE ?? 4);
  expect([1,4]).toContain(rate);
  expect(Number.isSafeInteger(pairs) && pairs >= 3).toBe(true);
  const only = process.env.VERDANT_CASE;
  if (only) expect(only).toMatch(/^(quality|performance)-(bare|full)$/);
  for (const quality of ['quality', 'performance']) for (const full of [false, true]) {
    const key = quality + (full ? '-full' : '-bare');
    if (only && only !== key) continue;
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const footing = await page.evaluate(async ({ quality, full }) => {
      const { civicRiseHeight, VERDANT_HALL_RISE_HEIGHT } = await import('/src/three/townLook.ts' as string);
      const g = globalThis as any, world = g.__game.scene.getScene('world');
      const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
      const { civicBuilding, civicBuildingTotalLays } = await import('/src/content/civicBuild.ts' as string);
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      enterWorldArea(world.state, 1, 0);
      world.state.player.level = 8;
      graphicsSettings.set(quality);
      view.setRequested('first-person');
      view.setThirdPerson(false);
      for (const id of ['verdant-stockyards', 'verdant-feed-barn']) {
        if (full) world.state.civic.lays[id] = civicBuildingTotalLays(civicBuilding(id));
        else world.state.civic.lays[id] = 0;
      }
      Object.assign(world.state.player, { x: 79 * 16, y: 87 * 16 });
      world.gridMovement.lastSafe = null;
      world.snapRenderPoseToState();
      g.__renderer3d.rebuildWorld();
      return civicRiseHeight(VERDANT_HALL_RISE_HEIGHT, 0);
    }, { quality, full });
    await page.waitForFunction(({ full, footing }) => {
      // Bare plots keep a loaded hall clipped at the height of the footings.
      const renderer = (globalThis as any).__renderer3d, root = renderer.worldRoot;
      const loaded = (id: string) => !!root.getObjectByName('shop-model.' + id + '.whole');
      return loaded('farm@1,0') && ['verdant-stockyards', 'verdant-feed-barn'].every(id => {
        const rise = renderer.civicRises.find((r: any) => r.id === id);
        return loaded(id) && (full ? !rise : rise?.cut.constant === footing);
      });
    }, { full, footing }, { timeout: 10000 }).catch(async error => {
      console.log(key, errors, await page.evaluate(() => {
        const g = globalThis as any, models: string[] = [];
        g.__renderer3d.worldRoot.traverse((o: any) => { if (o.name.startsWith('shop-model.')) models.push(o.name); });
        return [g.__game.scene.getScene('world').state.currentArea.key, models];
      }));
      throw error;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const { shots, runs } = await page.evaluate(async ({ paired, pairs, pasture, orchard }) => {
      const g = globalThis as any, world = g.__game.scene.getScene('world');
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const renderer = g.__renderer3d, gl = renderer.renderer, finish = renderer.finish;
      const original = finish.render, own = Object.hasOwn(finish, 'render'), reset = gl.info.autoReset;
      const shots: Record<string, string> = {};
      const runs = [];
      const stream = (await import('/src/three/quaterniusArt.ts' as string)).VegetationStream.prototype;
      const build = stream.buildPasture;
      const landmark = renderer.buildRegionalLandmark;
      let buildMs = 0;
      const plot = world.state.currentArea.verdantMill;
      if (paired && !plot) throw Error('Expected a selected mill plot');
      const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
      function pose(x: number, z: number, yaw: number) {
        Object.assign(world.state.player, { x: x * 16, y: z * 16 });
        world.gridMovement.lastSafe = null;
        world.snapRenderPoseToState();
        view.look.yawDegrees = yaw;
        view.look.pitchDegrees = 5;
      }
      // Capture once before timing. The farm panorama is a separate stand.
      const stops = [[1, 270], [24, 270], [48, 270], [60, 270], [79.5, 0], [60, 90], [48, 90], [24, 90], [1, 90]] as const;
      try {
        for (const [x, yaw] of stops) {
          pose(x, yaw ? 85 : 97, yaw);
          for (let i = 0; i < 12; i++) await frame();
          shots[x + '-' + yaw] = await new Promise<string>(resolve => {
            finish.render = function (...args: unknown[]) {
              original.apply(this, args);
              finish.render = original;
              resolve(gl.domElement.toDataURL('image/png'));
            };
          });
        }
        const cpu: number[] = [], draws: number[] = [], triangles: number[] = [];
        finish.render = function (...args: unknown[]) {
          gl.info.autoReset = false;
          gl.info.reset();
          const t = performance.now();
          try { original.apply(this, args); }
          finally { gl.info.autoReset = reset; }
          cpu.push(performance.now() - t);
          draws.push(gl.info.render.calls);
          triangles.push(gl.info.render.triangles);
        };
        if (pasture || orchard) stream.buildPasture = function () {
          const start = performance.now();
          build.call(this);
          if (this.pasture) buildMs += performance.now() - start;
        };
        // V5 trees were part of the landmark, V6 trees belong to the stream.
        if (orchard) renderer.buildRegionalLandmark = function () {
          const start = performance.now();
          landmark.call(this);
          if (this.state.currentArea.key === '1,0') buildMs += performance.now() - start;
        };
        for (let run = 0; run < 2 * pairs; run++) {
          buildMs = 0;
          const shown = !paired || run % 4 === 1 || run % 4 === 2;
          pose(1, 85, 270);
          if (paired) {
            // Rebuild both halves, including the original ground cover in
            // the control. All setup is outside the warm measured interval.
            g.__verdantV4 = pasture && !shown;
            g.__verdantV5 = orchard && !shown;
            if (orchard) {
              if (shown) world.state.regionalProgress.windmill = run%4 === 1 ? 'repaired' : 'searching';
              else delete world.state.regionalProgress.windmill;
            }
            world.state.currentArea.verdantMill = orchard || pasture || shown ? plot : null;
            renderer.rebuildWorld();
            await Promise.all(renderer.world.settlementReady);
            const mill = renderer.worldRoot.getObjectByName('landmark.verdant-windmill');
            if (orchard || pasture || shown ? !mill?.getObjectByName('mill') : !!mill) throw Error('Wrong mill in paired run');
            if (orchard && !!renderer.worldRoot.getObjectByName('sunwheel.apple-trees') !== shown) throw Error('Wrong orchard');
            if (pasture && !!renderer.worldRoot.getObjectByName('verdant.pasture') !== shown) throw Error('Wrong pasture in paired run');
          }
          for (let i = 0; i < 15; i++) await frame();
          cpu.length = draws.length = triangles.length = 0;
          const intervals: number[] = [];
          let last = await frame();
          for (let i = 0; i <= 156; i++) {
            if (orchard) {
              // West road, swing north at the barn, hold short of pickup,
              // then reverse and face the mill again. Same poses on V5.
              const t = Math.min(i,156-i);
              if (t<64) pose(1+1.48*t,85,i<78?270:90);
              else pose(95+(t-64)*.5,85-(t-64)*.9,i<78?327:147);
            } else if (i <= 78) pose(1 + i, 85, 270);
            else pose(157 - i, 85, 90);
            const now = await frame();
            intervals.push(now - last);
            last = now;
          }
          if (orchard) pose(101,74,330);
          else pose(79.5, 97, 0);
          for (let i = 0; i < 30; i++) {
            const now = await frame();
            intervals.push(now - last);
            last = now;
          }
          if (!cpu.length || world.state.currentArea.key !== '1,0') throw Error('Invalid Verdant replay');
          runs.push({ shown, buildMs, stage:world.state.regionalProgress.windmill, cpu: cpu.slice(), draws: draws.slice(), triangles: triangles.slice(), intervals,
            textures: gl.info.memory.textures, geometries: gl.info.memory.geometries });
        }
      } finally {
        delete g.__verdantV4;
        delete g.__verdantV5;
        if (orchard) delete world.state.regionalProgress.windmill;
        if (pasture || orchard) stream.buildPasture = build;
        if (orchard) delete renderer.buildRegionalLandmark;
        if (paired) world.state.currentArea.verdantMill = plot;
        if (own) finish.render = original; else delete finish.render;
        gl.info.autoReset = reset;
      }
      return { shots, runs };
    }, { paired: !!process.env.PAIRED, pairs, pasture: process.env.PAIRED === 'pasture', orchard:process.env.PAIRED==='orchard' });
    for (const [name, url] of Object.entries(shots)) {
      writeFileSync(`${dir}/${key}-${name}.png`, Buffer.from(url.split(',')[1]!, 'base64'));
    }
    const combinedSetup = process.env.PAIRED === 'orchard';
    writeFileSync(`${dir}/${key}.json`, JSON.stringify({ seed, quality, full, rate, combinedSetup, runs }));
    const q = (a: number[], p: number) => +[...a].sort((a, b) => a - b)[Math.floor(a.length * p)]!.toFixed(1);
    console.log(key, runs.map(r => [q(r.intervals, .5), q(r.intervals, .95), q(r.cpu, .5), q(r.cpu, .95)].join('/')).join(' '));
    expect(errors).toEqual([]);
  }
});
