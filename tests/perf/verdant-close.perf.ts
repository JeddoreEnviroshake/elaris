import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Separate from the moving route so timer queries do not affect its results.
// Hold beside the rail with the full grain strip and mill in view.
test('Verdant pasture at the bend, sustained Quality', async ({page},info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode','first-person'));
  await openApp(page,'render=3d');
  await waitForDebugHandles(page);
  const cdp = await page.context().newCDPSession(page);
  const rate = Number(process.env.VERDANT_CLOSE_RATE ?? 4);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  const result = await page.evaluate(async ({full,rate}) => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), renderer = g.__renderer3d;
    const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
    const { civicBuilding, civicBuildingTotalLays } = await import('/src/content/civicBuild.ts' as string);
    const gl: WebGL2RenderingContext = renderer.renderer.getContext();
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const finish = renderer.finish, original = finish.render, own = Object.hasOwn(finish,'render');
    const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
    graphicsSettings.set('quality');
    enterWorldArea(world.state,1,0);
    world.state.player.level = 8;
    for (const id of ['verdant-stockyards','verdant-feed-barn'])
      world.state.civic.lays[id] = full ? civicBuildingTotalLays(civicBuilding(id)) : 0;
    view.setRequested('first-person');
    view.setThirdPerson(false);
    Object.assign(world.state.player,{x:19*16,y:85*16});
    world.gridMovement.lastSafe = null;
    world.snapRenderPoseToState();
    view.look.yawDegrees = 302;
    view.look.pitchDegrees = -6;
    const runs = [];
    const restore = () => { if (own) finish.render = original; else delete finish.render; };
    const queries: WebGLQuery[] = [];
    try {
      for (let i=0;i<8;i++) {
        const shown = i%4===1 || i%4===2;
        g.__verdantV4 = !shown;
        renderer.rebuildWorld();
        await Promise.all(renderer.world.settlementReady);
        for(let j=0;j<35;j++) await frame();
        const mesh = renderer.worldRoot.getObjectByName('verdant.pasture');
        if (!!mesh !== shown || !renderer.worldRoot.getObjectByName('landmark.verdant-windmill'))
          throw Error('Unexpected pasture or mill');
        const gpu:number[] = [], cpu:number[] = [], intervals:number[] = [];
        if (timer) gl.getParameter(timer.GPU_DISJOINT_EXT);
        finish.render = function (...args: unknown[]) {
          const q = timer && (rate === 1 || cpu.length%4===0) ? gl.createQuery() : null;
          if (q) { queries.push(q); gl.beginQuery(timer.TIME_ELAPSED_EXT,q); }
          const start = performance.now();
          try { original.apply(this,args); }
          finally {
            cpu.push(performance.now()-start);
            if (q) gl.endQuery(timer.TIME_ELAPSED_EXT);
          }
        };
        let last = await frame();
        for (let j=0;j<187;j++) {
          const now = await frame();
          intervals.push(now-last);
          last = now;
        }
        restore();
        if (timer && queries.length) {
          for(let j=0;j<30 && !gl.getQueryParameter(queries.at(-1)!,gl.QUERY_RESULT_AVAILABLE);j++) await frame();
          const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
          for(const q of queries) {
            if (!disjoint && gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)) {
              const ms = gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
              if (ms>0) gpu.push(ms);
            }
            gl.deleteQuery(q);
          }
          queries.length=0;
        }
        runs.push({shown,cpu,intervals,gpu,triangles:mesh ? mesh.geometry.drawRange.count/3 : 0,
          geometries:renderer.renderer.info.memory.geometries,textures:renderer.renderer.info.memory.textures});
      }
    } finally {
      delete g.__verdantV4;
      restore();
      for(const q of queries) gl.deleteQuery(q);
    }
    return {full,rate,timer:!!timer,runs};
  },{full:info.project.name==='desktop',rate});
  const dir = 'tmp/verdant-route/'+(process.env.PASS ?? 'v5-close')+'/'+info.project.name;
  mkdirSync(dir,{recursive:true});
  writeFileSync(dir+'/close.json',JSON.stringify(result));
  for (const run of result.runs) {
    expect(run.cpu.length).toBeGreaterThan(0);
    if (run.shown) expect(run.triangles).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});
