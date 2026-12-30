import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

test('Orin accepts the orchard belt and starts the existing mill', async ({page},info) => {
  const out='tmp/verdant-route/v6-repair/'+info.project.name;
  mkdirSync(out,{recursive:true});
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(m.text())) errors.push(m.text());});
  await page.addInitScript(()=>localStorage.setItem('elaris.testViewMode','first-person'));
  await openApp(page,'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async()=>{
    const g=globalThis as any, world=g.__game.scene.getScene('world'), renderer=g.__renderer3d;
    const {enterWorldArea}=await import('/src/simulation/areas.ts' as string);
    const {townBuildingsInArea}=await import('/src/content/townBuildings.ts' as string);
    const {firstPersonView:view}=await import('/src/three/firstPersonView.ts' as string);
    enterWorldArea(world.state,1,0);
    g.poseMill=(x:number,z:number,yaw:number,pitch:number)=>{
      Object.assign(world.state.player,{x:x*16,y:z*16});
      world.gridMovement.lastSafe=null;
      world.snapRenderPoseToState();
      view.setRequested('first-person');
      view.setThirdPerson(false);
      view.look.yawDegrees=yaw;
      view.look.pitchDegrees=pitch;
    };
    g.ledger=()=>{
      g.poseMill(79,79,0,0);
      world.npcServiceOverlay.open(townBuildingsInArea('1,0').find((b:any)=>b.npcId==='orin-stockkeeper'));
    };
    g.poseMill(23,88,320,18);
    renderer.rebuildWorld();
    await Promise.all(renderer.world.settlementReady);
    g.originalMill=renderer.worldRoot.getObjectByName('landmark.verdant-windmill');
  });
  async function capture(name:string) {
    const data=await page.evaluate(async()=>{
      for(let i=0;i<35;i++) await new Promise(requestAnimationFrame);
      const r=(globalThis as any).__renderer3d,f=r.finish,original=f.render,own=Object.hasOwn(f,'render');
      return new Promise<string>(resolve=>{
        f.render=function(...args:unknown[]){
          if (own) f.render=original; else delete f.render;
          original.apply(this,args);
          resolve(r.renderer.domElement.toDataURL('image/png'));
        };
      });
    });
    writeFileSync(out+'/'+name+'.png',Buffer.from(data.split(',')[1]!,'base64'));
  }
  await capture('stopped');
  await page.evaluate(()=>(globalThis as any).ledger());
  await page.locator('[data-action-id="find-belt"]').click();
  await page.evaluate(()=>{
    const g=globalThis as any;
    g.__game.scene.getScene('world').npcServiceOverlay.close();
    g.poseMill(103,72,0,-19);
  });
  await capture('belt');
  const belt=()=>page.evaluate(()=>(globalThis as any).__renderer3d.worldRoot.getObjectByName('sunwheel.drive-belt')?.visible);
  expect(await belt()).toBe(true);
  await page.evaluate(()=>(globalThis as any).poseMill(103,69,0,-15));
  await expect.poll(belt).toBe(false);
  await page.evaluate(()=>(globalThis as any).ledger());
  await page.locator('[data-action-id="repair-mill"]').click();
  await expect(page.locator('[data-offer-id="mill-running"]')).toBeVisible();
  await page.evaluate(()=>{
    const g=globalThis as any;
    g.__game.scene.getScene('world').npcServiceOverlay.close();
    g.poseMill(23,88,320,18);
  });
  await capture('running');
  await capture('turn');
  expect(await page.evaluate(()=>{
    const g=globalThis as any;
    return g.originalMill && g.originalMill===g.__renderer3d.worldRoot.getObjectByName('landmark.verdant-windmill');
  })).toBe(true);
  expect(errors).toEqual([]);
});
