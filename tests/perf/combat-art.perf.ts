import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('first-person combat batches at eye level and across the lake', async ({page}, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(msg.text())) errors.push(msg.text());
  });
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const { firstPersonView: view } = await import(path);
    const world = (globalThis as any).__game.scene.getScene('world');
    Object.assign(world.state.player, {x: 24.5*16, y: 43.5*16});
    world.gridMovement.lastSafe = null;
    world.snapRenderPoseToState();
    view.setRequested('first-person');
    view.setThirdPerson(false);
    await new Promise(requestAnimationFrame);
    view.look.yawDegrees = 0;
    view.look.pitchDegrees = -10;
  });
  for (const scene of ['strike','chain','nova','crowd','reduced']) {
    const stats = await page.evaluate(async scene => {
      const renderer = (globalThis as any).__renderer3d;
      const fx = renderer.combatEffects;
      const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve));
      fx.clear();
      const from = {x:24.5,y:1.05,z:43.5}, to = {x:24.5,y:.95,z:40};
      const at = performance.now()-35000;
      const emit = (kind:string, color:number, x=0, z=0) => fx.emit({
        kind, color, from, to:{...to,x:to.x+x,z:to.z+z}, at, duration:100000, radius:1.5, critical:true,
      });
      if (scene==='strike') { emit('slash',0xffefd0); emit('impact',0xffcb70); }
      if (scene==='chain') { emit('chain',0x6ff3dc,-.75); emit('chain',0x6ff3dc,.75); }
      if (scene==='nova'||scene==='reduced') emit('nova',0xff8a3d);
      if (scene==='crowd') for(let i=0;i<24;i++) emit(i%3===0?'bolt':'impact',0x6ff3dc,(i%6-2.5)*.8,-Math.floor(i/6));
      for(let i=0;i<20;i++) await frame();
      let last = await frame();
      const samples = [];
      for(let i=0;i<60;i++) {
        const next = await frame();
        samples.push(next-last);
        last=next;
      }
      samples.sort((a,b)=>a-b);
      return { median:samples[30], p95:samples[56], batches:fx.root.children.length,
        glyphs:fx.root.children[0].count, shards:fx.root.children[1].count };
    },scene);
    console.log(info.project.name, scene, JSON.stringify(stats));
    expect(stats.batches).toBe(2);
    expect(stats.glyphs).toBeGreaterThan(0);
    expect(stats.glyphs).toBeLessThanOrEqual(192);
    expect(stats.shards).toBeLessThanOrEqual(512);
    if(scene==='reduced') expect(stats.shards).toBe(0);
    await page.screenshot({path:info.outputPath(scene+'.png'),scale:'css'});
    if(scene==='crowd') await page.emulateMedia({reducedMotion:'reduce'});
  }
  expect(errors).toEqual([]);
});
