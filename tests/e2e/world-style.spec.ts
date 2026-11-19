import { test, expect } from '@playwright/test';
import type * as THREE from 'three';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';
import type { TerrainRelief } from '../../src/three/terrainRelief';

type Debug = {
  __game:{scene:{getScene(key:string):{state:GameState;snapRenderPoseToState():void;performCreatureAttack(id:string):void}}};
  __renderer3d:{worldRoot:THREE.Group;entityRoot:THREE.Group;creatureRigs:Map<string,unknown>;
    setCameraOrientation(orientation:{yawDegrees:number;pitchDegrees:number}):void;
    getSnapshot():{drawCalls:number;triangles:number;interiorActive:boolean;combatEffectInstances:number;firstPerson:boolean}};
};

for (const phone of [false, true]) test.describe(`regional hills ${phone ? 'phone' : 'desktop'}`, () => {
  test.use({ viewport: phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone });
  test('grounds the camera and keeps pointer placement aligned with slopes', async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Shader Error|VALIDATE_STATUS/.test(message.text())) errors.push(message.text()); });
    await openApp(page, 'render=3d', 60_000); await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const url = '/src/simulation/areas.ts';
      const { enterWorldArea } = await import(url);
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
      enterWorldArea(scene.state, -3, 0); scene.snapRenderPoseToState();
    });
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.areaKey)).toBe('-3,0');
    const peak = await page.evaluate(() => {
      const debug = globalThis as unknown as Debug & { __renderer3d: { terrainRelief: TerrainRelief } };
      let peak = { x: 0, z: 0, height: 0 };
      for (let z = 20; z < 140; z++) for (let x = 20; x < 140; x++) {
        const height = debug.__renderer3d.terrainRelief.heightAt(x, z);
        if (height > peak.height) peak = { x, z, height };
      }
      const scene = debug.__game.scene.getScene('world');
      scene.state.player.x = peak.x * 16; scene.state.player.y = peak.z * 16; scene.snapRenderPoseToState();
      return peak;
    });
    expect(peak.height).toBeGreaterThan(1);
    await page.waitForTimeout(1500);
    const pickError = await page.evaluate(peak => {
      const renderer = (globalThis as any).__renderer3d;
      const point = renderer.camera.position.clone().set(peak.x, peak.height - .08, peak.z).project(renderer.camera);
      const bounds = document.querySelector('#elaris-three-canvas')!.getBoundingClientRect();
      const hit = renderer.raycastGround(bounds.left + (point.x + 1) * bounds.width / 2, bounds.top + (1 - point.y) * bounds.height / 2);
      return hit ? Math.hypot(hit.worldX / 16 - peak.x, hit.worldY / 16 - peak.z) : 100;
    }, peak);
    expect(pickError).toBeLessThan(.05);
    await page.evaluate(async () => {
      const url = '/src/three/firstPersonView.ts';
      const { firstPersonView } = await import(url); firstPersonView.setRequested('first-person');
      firstPersonView.look.pitchDegrees = -8;
      firstPersonView.look.yawDegrees = 140;
    });
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__renderer3d.getSnapshot().firstPerson)).toBe(true);
    const cameraError = await page.evaluate(() => {
      const renderer = (globalThis as any).__renderer3d, p = renderer.firstPersonCamera.position;
      const elevation = ((globalThis as unknown as Debug).__game.scene.getScene('world').state.player.elevation ?? 0) / 1000;
      return Math.abs(p.y - renderer.terrainRelief.heightAt(p.x, p.z) - elevation - 1.5);
    });
    expect(cameraError).toBeLessThan(.01);
    await page.screenshot({ path: `tmp/terrain-hills-${phone ? 'phone' : 'desktop'}.png`, style: '[data-quest-celebration]{visibility:hidden!important}' });
    expect(errors).toEqual([]);
  });
});

test('the remaining town buildings share the textured style', async ({page})=>{
  const errors:string[]=[]; page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:1440,height:900});
  await openApp(page,'render=3d'); await waitForDebugHandles(page);
  await expect.poll(()=>page.evaluate(()=>{
    const root=(globalThis as unknown as Debug).__renderer3d.worldRoot;
    return ['church','market','tavern','armoury'].every(id=>root.getObjectByName(`town.${id}`)?.userData.quaterniusReady);
  }),{timeout:15_000}).toBe(true);
  await page.evaluate(()=>{
    const debug=globalThis as unknown as Debug, scene=debug.__game.scene.getScene('world');
    scene.state.player.x=81*16;scene.state.player.y=85*16;scene.snapRenderPoseToState();
    debug.__renderer3d.setCameraOrientation({yawDegrees:-15,pitchDegrees:52});
  });
  await page.waitForTimeout(2200);
  const snapshot=await page.evaluate(()=>(globalThis as unknown as Debug).__renderer3d.getSnapshot());
  expect(snapshot.drawCalls).toBeLessThan(950);
  expect(snapshot.triangles).toBeLessThan(650_000);
  await page.screenshot({path:'tmp/world-style-town.png'});
  expect(errors).toEqual([]);
});

test('outposts and streamed regional vegetation reuse the same models',async({page})=>{
  test.setTimeout(90_000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/\[3d\] Unable|Shader Error/.test(message.text()))errors.push(message.text());});
  await openApp(page,'render=3d');await waitForDebugHandles(page);
  for(const site of [{x:1,y:0,building:'farm'},{x:2,y:0,building:'magic-shop'},{x:-1,y:3,building:'church'}]) {
    await page.evaluate(async(site)=>{
      const url='/src/simulation/areas.ts';
      const {enterWorldArea}=await import(url);
      const scene=(globalThis as unknown as Debug).__game.scene.getScene('world');
      enterWorldArea(scene.state,site.x,site.y);
      scene.state.player.x=79*16;scene.state.player.y=83*16;scene.snapRenderPoseToState();
    },site);
    await expect.poll(()=>page.evaluate(id=>(globalThis as unknown as Debug).__renderer3d.worldRoot
      .getObjectByName(`town.${id}`)?.userData.quaterniusReady===true,site.building),{timeout:15_000}).toBe(true);
    const cells=await page.evaluate(()=>(globalThis as unknown as Debug).__renderer3d.worldRoot.getObjectByName('regional-vegetation')?.children.length??0);
    expect(cells).toBeGreaterThan(0);expect(cells).toBeLessThanOrEqual(9);
    await page.waitForTimeout(900);
    const previewStyle='[data-quest-celebration] { visibility: hidden !important; }';
    if(site.building==='farm')await page.screenshot({path:'tmp/world-style-farm.png',style:previewStyle});
    if(site.building==='magic-shop')await page.screenshot({path:'tmp/world-style-arcanum.png',style:previewStyle});
    await page.evaluate(()=>{
      const scene=(globalThis as unknown as Debug).__game.scene.getScene('world');
      scene.state.player.x=110*16;scene.state.player.y=110*16;scene.snapRenderPoseToState();
    });
    await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as Debug).__renderer3d.worldRoot
      .getObjectByName('regional-vegetation')?.getObjectByName('vegetation:9,9')!==undefined)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('walk-in rooms load their stonework and timber inside the town buildings',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/\[3d\] Unable|Shader Error/.test(message.text()))errors.push(message.text());});
  await page.setViewportSize({width:1280,height:900});
  await openApp(page,'render=3d');await waitForDebugHandles(page);
  // Standing just inside the tavern's doorway: the room is part of the world.
  await page.evaluate(()=>{
    const scene=(globalThis as unknown as Debug).__game.scene.getScene('world');
    scene.state.player.x=91*16;scene.state.player.y=87.2*16;scene.snapRenderPoseToState();
  });
  await expect.poll(()=>page.evaluate(()=>{
    const root=(globalThis as unknown as Debug).__renderer3d.worldRoot;
    const room=root.getObjectByName('town-room:tavern');
    const floor=room?.getObjectByName('room-floor:tavern') as THREE.Mesh|undefined;
    return !!floor&&(floor.material as THREE.MeshStandardMaterial).map!==null
      && !!root.getObjectByName('town.tavern')?.getObjectByName('batch.entrance.wall-window')
      && (globalThis as unknown as Debug).__renderer3d.getSnapshot().interiorActive;
  })).toBe(true);
  await expect(page.getByRole('button',{name:'Enter Tavern',exact:true})).toHaveCount(0);
  await page.screenshot({path:'tmp/world-style-tavern-interior.png'});
  expect(errors).toEqual([]);
});

test('woodland scenery and articulated combatants remain in the real-time overworld',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await openApp(page,'render=3d');await waitForDebugHandles(page);
  await page.evaluate(()=>{
    const scene=(globalThis as unknown as Debug).__game.scene.getScene('world');
    const state=scene.state;
    state.player.x=67*16;state.player.y=84*16;scene.snapRenderPoseToState();
    state.tools=[{instanceId:'style-sword',definitionId:'iron-sword',durability:230,maxDurability:230,powerRank:0,speedRank:0,durabilityRank:0}];
    state.equippedToolId='style-sword';state.actionCooldownUntilTick=0;
    state.wildCreatures=[{...state.wildCreatures[0]!,id:'style-combatant',speciesId:'tuftle',x:state.player.x+12,y:state.player.y,
      homeX:state.player.x+12,homeY:state.player.y,hp:500,maxHp:500,aggroUntilTick:0,nextAttackTick:999999}];
  });
  await expect.poll(()=>page.evaluate(()=>{
    const renderer=(globalThis as unknown as Debug).__renderer3d;
    return renderer.creatureRigs.has('style-combatant')&&!!renderer.worldRoot.getObjectByName('grove.wind-swept-understory')
      &&!!renderer.entityRoot.getObjectByName('expressive-eyes');
  })).toBe(true);
  const damage=await page.evaluate(()=>{
    const scene=(globalThis as unknown as Debug).__game.scene.getScene('world');
    const before=scene.state.wildCreatures[0]!.hp;scene.performCreatureAttack('style-combatant');
    return before-scene.state.wildCreatures[0]!.hp;
  });
  expect(damage).toBeGreaterThan(0);
  await expect(page.locator('#elaris-three-canvas')).toBeVisible();
  await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
  await page.screenshot({path:'tmp/world-style-battle.png'});
  expect(errors).toEqual([]);
});
