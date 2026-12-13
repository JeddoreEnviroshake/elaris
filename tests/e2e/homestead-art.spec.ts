import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState, type BuildingState } from '../../src/simulation/state';
import { BUILDABLES } from '../../src/content/buildingParts';
import { storageBoxContents } from '../../src/simulation/storageBox';
import { openApp, reloadApp, waitForDebugHandles } from './app';

if(process.platform==='win32')test.use({launchOptions:{args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']}});
const stage=process.env.ELARIS_VISUAL_STAGE??'after',before=stage==='before';
const captureStyle='[data-quest-celebration] {visibility:hidden!important;}';

test('crafted rooms preserve their layout, services and steady frame budget',async({page})=>{
  test.setTimeout(240_000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Shader Error|\[3d\] Unable/.test(m.text()))errors.push(m.text());});
  await page.setViewportSize({width:1280,height:800});await openApp(page);await waitForDebugHandles(page);
  const directory=resolve('tmp/homestead-art',stage,'interiors');mkdirSync(directory,{recursive:true});
  const results:unknown[]=[];
  for(const site of [{id:'weaponsmith',x:0,y:0},{id:'market',x:0,y:0},{id:'church',x:0,y:0},{id:'armoury',x:0,y:0},
    {id:'tavern',x:0,y:0},{id:'arena',x:0,y:0},{id:'farm',x:1,y:0},{id:'magic-shop',x:2,y:0}]) {
    await page.evaluate(async site=>{
      const path='/src/simulation/areas.ts';const {enterWorldArea}=await import(path);
      const d=globalThis as any,s=d.__game.scene.getScene('world');
      if(s.state.currentArea.key!==`${site.x},${site.y}`)enterWorldArea(s.state,site.x,site.y);
      s.previewTownInteriorForQa(site.id);d.__renderer3d.setCameraOrientation({yawDegrees:-15,pitchDegrees:57});
    },site);
    await expect.poll(()=>page.evaluate(()=>(globalThis as any).__renderer3d.getSnapshot().interiorActive)).toBe(true);
    await page.waitForTimeout(1400);
    if(!before)await expect.poll(()=>page.evaluate(id=>!!(globalThis as any).__renderer3d.worldRoot.getObjectByName(`interior-craft.${id}`),site.id)).toBe(true);
    await page.screenshot({path:resolve(directory,`${site.id}-overhead.png`),style:captureStyle});
    await page.evaluate(()=>{
      const d=globalThis as any,s=d.__game.scene.getScene('world');
      d.__renderer3d.frameWorkTimes=new d.__renderer3d.frameWorkTimes.constructor(400);s.frameTimes=new s.frameTimes.constructor(400);
    });await page.waitForTimeout(1200);
    const sample=await page.evaluate(()=>{
      const d=globalThis as any,r=d.__renderer3d.getSnapshot(),s=d.__game.scene.getScene('world');
      return{room:r.interiorId,draws:r.drawCalls,triangles:r.triangles,cpu:r.frameWork,frames:s.getPerformanceSnapshot().frameTimes};
    });results.push(sample);expect(sample.cpu.p95Ms).toBeLessThan(16.67);expect(sample.draws).toBeLessThan(850);
    await page.getByRole('button',{name:'First person',exact:true}).click();
    await page.evaluate(async id=>{
      const path='/src/three/firstPersonView.ts',artPath='/src/three/elarisTownArt.ts',sitesPath='/src/content/townBuildings.ts';
      const {firstPersonView}=await import(path),{elarisEntranceFrame}=await import(artPath),{townBuildingsInArea}=await import(sitesPath);
      const s=(globalThis as any).__game.scene.getScene('world'),building=townBuildingsInArea(s.state.currentArea.key).find((b:any)=>b.id===id)!;
      firstPersonView.look.yawDegrees=elarisEntranceFrame(building).rotation*180/Math.PI;firstPersonView.look.pitchDegrees=-12;
    },site.id);await page.waitForTimeout(500);
    await page.screenshot({path:resolve(directory,`${site.id}-eye-level.png`),style:captureStyle});
    if(site.id==='tavern'||site.id==='magic-shop') {
      await page.setViewportSize({width:390,height:844});await page.screenshot({path:resolve(directory,`${site.id}-phone.png`),style:captureStyle});
      await page.setViewportSize({width:1280,height:800});
    }
    await page.getByRole('button',{name:'First person',exact:true}).click();
  }
  writeFileSync(resolve(directory,'performance.json'),JSON.stringify(results,null,2));expect(errors).toEqual([]);
});

for(const mobile of [false,true])test.describe(mobile?'phone saved construction':'desktop saved construction',()=>{
test.use({viewport:mobile?{width:390,height:844}:{width:1280,height:800},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1});
test('a saved homestead keeps every part, rotation, stored item and live hinge',async({page})=>{
  test.setTimeout(180_000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:mobile?'reduce':'no-preference'});
  await openApp(page);await waitForDebugHandles(page);
  const fixture=createInitialState(42);fixture.inventory.wood=37;fixture.inventory.fiber=23;
  fixture.buildings=BUILDABLES.filter(b=>b.id!=='environment-marker').map((b,i):BuildingState=>({
    id:`crafted-${b.id}`,definitionId:b.id,tileX:37+(i%8)*4,tileY:111+Math.floor(i/8)*4,
    ...(b.layer==='boundary'?{boundaryEdge:'north' as const}:{}),rotated:i%3===0,
  }));
  fixture.buildings.find(b=>b.definitionId==='field-cache')!.storage={...fixture.inventory,wood:19};
  fixture.buildings.find(b=>b.definitionId==='warehouse')!.storage={...fixture.inventory,stone:29};
  for(const building of fixture.buildings.filter(b=>b.storage))storageBoxContents(building);
  fixture.buildings.find(b=>b.definitionId==='turret')!.turret={ammo:7,nextFireTick:0};
  // A dense floor is deliberately repeated: craftsmanship must scale to a real build.
  for(let y=0;y<10;y++)for(let x=0;x<12;x++)fixture.buildings.push({id:`home-floor-${x}-${y}`,definitionId:'wood-floor',tileX:75+x,tileY:111+y});
  await page.evaluate(async state=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world');Object.assign(s.state,state);
    s.state.player.x=80*16;s.state.player.y=122*16;s.snapRenderPoseToState();
    await d.__controller.saveCritical();await d.__controller.flushAndRelease();
  },fixture);await reloadApp(page);await waitForDebugHandles(page);
  await page.evaluate(async()=>{await(globalThis as any).__renderer3d.prepare();});await page.waitForTimeout(800);
  const directory=resolve('tmp/homestead-art',stage,'construction',mobile?'phone':'desktop');mkdirSync(directory,{recursive:true});
  await page.screenshot({path:resolve(directory,'dense-homestead.png'),style:captureStyle});
  for(const site of [{name:'floors-and-walls',x:51,y:114},{name:'facilities',x:51,y:126},{name:'worksites',x:51,y:134}]) {
    await page.evaluate(site=>{
      const d=globalThis as any,s=d.__game.scene.getScene('world');s.state.player.x=site.x*16;s.state.player.y=site.y*16;s.snapRenderPoseToState();
      d.__renderer3d.setCameraOrientation({yawDegrees:-15,pitchDegrees:52});
    },site);await page.waitForTimeout(800);await page.screenshot({path:resolve(directory,`${site.name}.png`),style:captureStyle});
  }
  await page.evaluate(()=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world');s.state.player.x=72*16;s.state.player.y=122*16;
    s.state.gameBalance.camera.yawTenths=0;s.snapRenderPoseToState();
  });await page.waitForTimeout(1000);
  await page.evaluate(()=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world');d.__renderer3d.frameWorkTimes=new d.__renderer3d.frameWorkTimes.constructor(400);
    s.frameTimes=new s.frameTimes.constructor(400);
  });
  await page.keyboard.down('d');try{await page.waitForTimeout(2500);}finally{await page.keyboard.up('d');}
  const result=await page.evaluate(()=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world'),r=d.__renderer3d.getSnapshot();
    return{parts:s.state.buildings.map((b:any)=>({id:b.id,definitionId:b.definitionId,tileX:b.tileX,tileY:b.tileY,rotated:b.rotated??false})),
      wood:s.state.inventory.wood,fiber:s.state.inventory.fiber,cache:s.state.buildings.find((b:any)=>b.definitionId==='field-cache').storage.wood,
      warehouse:s.state.buildings.find((b:any)=>b.definitionId==='warehouse').storage.stone,x:s.state.player.x/16,
      draws:r.drawCalls,triangles:r.triangles,cpu:r.frameWork,frames:s.getPerformanceSnapshot().frameTimes};
  });
  expect(result.parts).toEqual(fixture.buildings.map(b=>({id:b.id,definitionId:b.definitionId,tileX:b.tileX,tileY:b.tileY,rotated:b.rotated??false})));
  expect(result).toMatchObject({wood:37,fiber:23,cache:19,warehouse:29});expect(result.x).toBeGreaterThan(85);
  expect(result.cpu.p95Ms).toBeLessThan(16.67);expect(result.frames.p95Ms).toBeLessThan(33.5);
  writeFileSync(resolve(directory,'performance.json'),JSON.stringify(result,null,2));expect(errors).toEqual([]);
});
});
