import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('wilderness shorelines and landforms from player height', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(m.text())) errors.push(m.text()); });
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  for (const theme of ['meadow','forest','thicket','marsh']) {
    const spot = await page.evaluate(async theme => {
      const { describeArea, enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      const { terrainAt, wildernessWaterDistanceAt } = await import('/src/simulation/landscape.ts' as string);
      const { isWildernessArea } = await import('/src/content/worldGeography.ts' as string);
      const { wildernessReserved } = await import('/src/content/wildernessLandforms.ts' as string);
      const world = (globalThis as any).__game.scene.getScene('world');
      const { state } = world;
      for (let y=-3;y<=3;y++) for (let x=-3;x<=3;x++) {
        const area=describeArea(state.seed,x,y);
        if (area.theme!==theme || !isWildernessArea(area)) continue;
        for (let j=14;j<146;j+=2) for (let i=14;i<146;i+=2) {
          if (terrainAt(state.seed,area,i,j)!=='ground' || wildernessReserved(state.seed,area,i,j,6)
            || wildernessWaterDistanceAt(state.seed,area,i+.5,j+.5)<2) continue;
          const yaw=[0,90,180,-90].find(angle=>{
            const a=angle*Math.PI/180;
            return wildernessWaterDistanceAt(state.seed,area,i+.5+7*Math.sin(a),j+.5-7*Math.cos(a))<-.5;
          });
          if(yaw===undefined)continue;
          enterWorldArea(state,x,y);
          Object.assign(state.player,{x:(i+.5)*16,y:(j+.5)*16});
          world.gridMovement.lastSafe=null;
          world.snapRenderPoseToState();
          world.beginAreaTransition();
          return {key:area.key,i,j,yaw:-yaw};
        }
      }
      throw new Error('Missing shore for '+theme);
    }, theme);
    await page.waitForFunction(key => {
      const g=globalThis as any;
      return !g.__game.scene.getScene('world').transitioningArea && g.__renderer3d.areaKey===key;
    },spot.key,{timeout:45000});
    await page.evaluate(async yaw => {
      const {firstPersonView:view}=await import('/src/three/firstPersonView.ts' as string);
      view.setRequested('first-person');
      view.setThirdPerson(false);
      await new Promise(requestAnimationFrame);
      view.look.yawDegrees=yaw;
      view.look.pitchDegrees=-12;
    },spot.yaw);
    await page.waitForTimeout(1200);
    const stats=await page.evaluate(async () => {
      const r=(globalThis as any).__renderer3d;
      const frame=()=>new Promise<number>(resolve=>requestAnimationFrame(resolve));
      const times=[];
      let previous=await frame();
      for(let i=0;i<60;i++){
        const now=await frame();
        times.push(now-previous);
        previous=now;
      }
      times.sort((a,b)=>a-b);
      const {drawCalls,triangles}=r.getSnapshot();
      return {drawCalls,triangles,median:times[30],p95:times[56],reeds:r.worldRoot.getObjectByName('wilderness.bank-reeds')?.count};
    });
    console.log(info.project.name,theme,JSON.stringify({...spot,...stats}));
    expect(stats.reeds).toBeLessThanOrEqual(240);
    expect(stats.drawCalls).toBeGreaterThan(0);
    await page.screenshot({path:info.outputPath(theme+'.png'),scale:'css'});
    const portrait=page.viewportSize();
    if(info.project.name==='phone-viewport') await page.setViewportSize({width:839,height:412});
    const peak=await page.evaluate(async () => {
      const {firstPersonView:view}=await import('/src/three/firstPersonView.ts' as string);
      const g=globalThis as any, world=g.__game.scene.getScene('world');
      const terrain=g.__renderer3d.terrainRelief;
      let high=0, x=0, z=0;
      for(let j=30;j<130;j++) for(let i=30;i<130;i++){
        const h=terrain.heightAt(i+.5,j+.5);
        if(h>high){high=h;x=i+.5;z=j+.5;}
      }
      Object.assign(world.state.player,{x:x*16,y:z*16});
      world.gridMovement.lastSafe=null;
      world.snapRenderPoseToState();
      view.setThirdPerson(true);
      view.look.yawDegrees=0;
      view.look.pitchDegrees=-17;
      return high;
    });
    expect(peak).toBeGreaterThan(.1);
    await page.waitForTimeout(800);
    await page.screenshot({path:info.outputPath(theme+'-hill.png'),scale:'css'});
    if(portrait && info.project.name==='phone-viewport') await page.setViewportSize(portrait);
  }
  expect(errors).toEqual([]);
});
