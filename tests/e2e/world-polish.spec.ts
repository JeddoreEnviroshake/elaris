import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { openApp, reloadApp, setViewMode, waitForDebugHandles } from './app';
import { createInitialState } from '../../src/simulation/state';

if (process.platform === 'win32') test.use({ launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] } });
const captureStyle='[data-quest-celebration] { visibility:hidden !important; }';

for (const mobile of [false, true]) test.describe(mobile ? 'phone world art' : 'desktop world art', () => {
  test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  test('settlements and all six region types load, stream and render within budget', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', message => { if (/Shader Error|VALIDATE_STATUS|\[3d\] Unable/.test(message.text())) errors.push(message.text()); });
    await openApp(page); await waitForDebugHandles(page);
    await page.evaluate(async state => {
      const d = globalThis as any;
      Object.assign(d.__game.scene.getScene('world').state, state);
      await d.__controller.saveCritical(); await d.__controller.flushAndRelease();
    }, createInitialState(42));
    await reloadApp(page); await waitForDebugHandles(page);
    const directory = resolve('tmp/world-polish', process.env.ELARIS_VISUAL_STAGE ?? 'after', mobile ? 'phone' : 'desktop');
    mkdirSync(directory, { recursive: true });
    const results: unknown[] = [];
    for (const area of [{ x: 0, y: 0, theme: 'elaris' }, { x: 1, y: 0, theme: 'meadow' },
      { x: 2, y: 0, theme: 'forest' }, { x: -3, y: 0, theme: 'mountain' },
      { x: 2, y: -2, theme: 'thicket' }, { x: -2, y: -2, theme: 'marsh' }]) {
      await page.evaluate(async area => {
        const path = '/src/simulation/areas.ts'; const { enterWorldArea } = await import(path);
        const d = globalThis as any, scene = d.__game.scene.getScene('world');
        if (scene.state.currentArea.key !== `${area.x},${area.y}`) enterWorldArea(scene.state, area.x, area.y);
        scene.state.player.x = 80 * 16; scene.state.player.y = 83 * 16; scene.snapRenderPoseToState();
        d.__renderer3d.setCameraOrientation({ yawDegrees: -15, pitchDegrees: 52 });
      }, area);
      await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.areaKey)).toBe(`${area.x},${area.y}`);
      await page.evaluate(async () => { await (globalThis as any).__renderer3d.prepare(); });
      await page.waitForTimeout(1100);
      await page.screenshot({ path: resolve(directory, `${area.theme}-settlement.png`),style:captureStyle });
      await page.evaluate(() => {
        const d = globalThis as any, scene = d.__game.scene.getScene('world');
        const tree = scene.state.resourceNodes.find((n: any) => n.kind === 'tree' && n.hp > 0
          && n.x / 16 > 30 && n.x / 16 < 125 && n.y / 16 > 30 && n.y / 16 < 125);
        if (tree) { scene.state.player.x = tree.x + 18; scene.state.player.y = tree.y + 36; scene.snapRenderPoseToState(); }
      });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: resolve(directory, `${area.theme}-landscape.png`),style:captureStyle });
      await page.evaluate(() => {
        const d = globalThis as any, scene = d.__game.scene.getScene('world');
        d.__renderer3d.frameWorkTimes = new d.__renderer3d.frameWorkTimes.constructor(400);
        scene.frameTimes = new scene.frameTimes.constructor(400);
      });
      await page.waitForTimeout(1500);
      const sample = await page.evaluate(() => {
        const d = globalThis as any, r = d.__renderer3d, s = d.__game.scene.getScene('world');
        const snapshot = r.getSnapshot();
        return { theme: s.state.currentArea.theme, draws: snapshot.drawCalls, triangles: snapshot.triangles,
          cpu: snapshot.frameWork, frames: s.getPerformanceSnapshot().frameTimes,
          cells: r.vegetation.root.children.length, residentCells: r.vegetation.residentCellCount };
      });
      results.push(sample);
      expect(sample.theme).toBe(area.theme); expect(sample.cells).toBeLessThanOrEqual(9);
      expect(sample.residentCells).toBeLessThanOrEqual(21);
      expect(sample.draws).toBeLessThan(650); expect(sample.triangles).toBeLessThan(700_000);
      expect(sample.cpu.p95Ms).toBeLessThan(16.67);
      await setViewMode(page, 'first-person');
      await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.firstPersonFrame)).toBe(true);
      await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(directory, `${area.theme}-eye-level.png`),style:captureStyle });
      await setViewMode(page, 'overhead');
      await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.firstPersonFrame)).toBe(false);
      await page.evaluate(() => {
        const d=globalThis as any,scene=d.__game.scene.getScene('world');
        scene.state.player.x=64*16;scene.state.player.y=85*16;scene.state.gameBalance.camera.yawTenths=0;
        scene.snapRenderPoseToState();
      });
      await page.waitForTimeout(900);
      await page.evaluate(() => {
        const d=globalThis as any,scene=d.__game.scene.getScene('world');
        d.__renderer3d.frameWorkTimes=new d.__renderer3d.frameWorkTimes.constructor(400);
        scene.frameTimes=new scene.frameTimes.constructor(400);
      });
      await page.keyboard.down('d');
      try{await page.waitForTimeout(2500);}finally{await page.keyboard.up('d');}
      const travel=await page.evaluate(() => {
        const d=globalThis as any,scene=d.__game.scene.getScene('world');
        return {travelTheme:scene.state.currentArea.theme,x:scene.state.player.x/16,cpu:d.__renderer3d.getSnapshot().frameWork,
          frames:scene.getPerformanceSnapshot().frameTimes};
      });
      results.push(travel);
      expect(travel.x).toBeGreaterThan(75);
      expect(travel.cpu.p95Ms).toBeLessThan(16.67);expect(travel.frames.p95Ms).toBeLessThan(33.5);
    }
    writeFileSync(resolve(directory, 'performance.json'), JSON.stringify(results, null, 2));
    console.log(`${mobile ? 'phone' : 'desktop'} regions: ${JSON.stringify(results)}`);
    expect(errors).toEqual([]);
  });
});

test('every service has distinct craft and a clear, working doorway in both regions',async({page})=>{
  test.setTimeout(180_000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(/Shader Error|\[3d\] Unable/.test(message.text()))errors.push(message.text());});
  await openApp(page);await waitForDebugHandles(page);
  const directory=resolve('tmp/world-polish/after/buildings');mkdirSync(directory,{recursive:true});
  await setViewMode(page, 'first-person');
  for(const site of [{id:'church',x:0,y:0},{id:'armoury',x:0,y:0},{id:'market',x:0,y:0},
    {id:'tavern',x:0,y:0},{id:'arena',x:0,y:0},{id:'farm',x:1,y:0},{id:'magic-shop',x:2,y:0},{id:'weaponsmith',x:-3,y:0}]) {
    await page.evaluate(async site=>{
      const areasPath='/src/simulation/areas.ts',buildingsPath='/src/content/townBuildings.ts';
      const artPath='/src/three/elarisTownArt.ts',viewPath='/src/three/firstPersonView.ts';
      const {enterWorldArea}=await import(areasPath),{townBuildingsInArea}=await import(buildingsPath);
      const {elarisEntranceFrame}=await import(artPath),{firstPersonView}=await import(viewPath);
      const d=globalThis as any,scene=d.__game.scene.getScene('world');
      // Mara's Cinderpost refuge is a ruin until Elaris falls and sends her there.
      const fallPath='/src/simulation/elarisFall.ts',{isTownBuildingStanding}=await import(fallPath);
      if(site.id==='weaponsmith')scene.state.restoration.fallenAtTick=scene.state.tick;
      if(scene.state.currentArea.key!==`${site.x},${site.y}`)enterWorldArea(scene.state,site.x,site.y);
      const building=townBuildingsInArea(`${site.x},${site.y}`).find((b:any)=>b.id===site.id)!;
      if(!isTownBuildingStanding(scene.state,building))throw new Error(`${site.id} is a ruin here`);
      const frame=elarisEntranceFrame(building),distance=site.id==='arena'?8:site.id==='magic-shop'?7:5.5;
      scene.state.player.x=(building.footprint.tileX+building.footprint.tilesWide/2+frame.x+Math.sin(frame.rotation)*distance)*16;
      scene.state.player.y=(building.footprint.tileY+building.footprint.tilesHigh/2+frame.z+Math.cos(frame.rotation)*distance)*16;
      scene.snapRenderPoseToState();firstPersonView.look.yawDegrees=frame.rotation*180/Math.PI;firstPersonView.look.pitchDegrees=12;
    },site);
    // Elaris's own buildings are Blender models. Regional branches are still
    // built from the kit, where a forge has its own craft.
    const craft=site.x===0&&site.y===0?`shop-model.${site.id}.whole`
      :site.id==='weaponsmith'?'forge.authored-craft':`settlement-craft.${site.id}`;
    await expect.poll(()=>page.evaluate(({site,craft})=>{
      const r=(globalThis as any).__renderer3d,building=r.worldRoot.getObjectByName(`town.${site.id}`);
      return r.areaKey===`${site.x},${site.y}`&&!!building?.getObjectByName(craft)
        &&!!building?.getObjectByName(`building-sign.${site.id}`);
    },{site,craft})).toBe(true);
    await page.evaluate(async()=>{await(globalThis as any).__renderer3d.prepare();});await page.waitForTimeout(700);
    await page.screenshot({path:resolve(directory,`${site.id}.png`),style:captureStyle});
    // Walk through the original entrance using forward input. Visual additions
    // must not require a new collision rule or move a saved door.
    if(site.id!=='arena') {
      await page.keyboard.down('w');
      try {
        await expect.poll(()=>page.evaluate(()=>(globalThis as any).__renderer3d.getSnapshot().interiorActive),
          {message:`Walk through ${site.id}'s existing doorway`,timeout:5000}).toBe(true);
      } finally { await page.keyboard.up('w'); }
    }
  }
  expect(errors).toEqual([]);
});
