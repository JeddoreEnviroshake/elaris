import { expect,test } from '@playwright/test';
import { mkdirSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APP_URL,enterWorld,reloadApp,waitForDebugHandles } from './app';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { openMenuTab } from './menu';

if(process.platform==='win32')test.use({launchOptions:{args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']}});
const stage=process.env.ELARIS_VISUAL_STAGE??'after';
for(const view of [{name:'desktop',width:1440,height:900},{name:'phone',width:390,height:844},{name:'landscape',width:844,height:390}]) {
test(`interface art stays usable and save-safe on ${view.name}`,async({page})=>{
  test.setTimeout(180_000);await page.setViewportSize(view);
  if(view.name!=='desktop')await page.emulateMedia({reducedMotion:'reduce'});
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  const directory=resolve('tmp/interface-art',stage,view.name);mkdirSync(directory,{recursive:true});
  await page.goto(APP_URL);await expect(page.getByRole('main',{name:'World menu'})).toBeVisible();
  await page.screenshot({path:resolve(directory,'world-menu.png')});await enterWorld(page);await waitForDebugHandles(page);
  const fixture=createInitialState(42);fixture.onboarding=createOpeningChapter(42,true);
  fixture.inventory.wood=17;fixture.inventory.stone=12;fixture.inventory.fiber=23;fixture.inventory.berry=8;
  fixture.coins=147;fixture.player.hp=72;fixture.player.stamina=65;fixture.player.mana=22;
  fixture.tools.push({instanceId:'ui-preserved-axe',definitionId:'wooden-axe',durability:17,maxDurability:30,powerRank:0,speedRank:0,durabilityRank:0});
  fixture.equippedToolId='ui-preserved-axe';
  fixture.ownedCreatures.push({id:'ui-moss',speciesId:'tuftle',name:'Moss',role:'follow',assignment:null,worksiteId:null,nextWorkTick:0,bondXp:11,selectedBattleAbilityId:'tuftle-guard'});
  await page.evaluate(async fixture=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world');Object.assign(s.state,fixture);
    await d.__controller.saveCritical();await d.__controller.flushAndRelease();
  },fixture);await reloadApp(page);await waitForDebugHandles(page);
  await page.waitForTimeout(700);await page.screenshot({path:resolve(directory,'hud.png'),style:'[data-quest-celebration]{visibility:hidden!important}'});
  if(stage!=='before'&&view.name==='phone') {
    const hotbar=await page.getByRole('toolbar',{name:'Hotbar'}).boundingBox();
    // This spec plays the real first-person view, where the screen itself moves the player and no pad is drawn.
    await expect(page.locator('[data-dpad-base]')).toBeHidden();
    const action=await page.getByRole('button',{name:'Gather',exact:true}).boundingBox();
    // The hotbar lies along the bottom edge, under the thumb buttons.
    expect(action!.y+action!.height).toBeLessThanOrEqual(hotbar!.y);expect(hotbar!.y+hotbar!.height).toBeLessThanOrEqual(view.height);
  }
  const hotbarIcon=await page.getByRole('toolbar',{name:'Hotbar'}).locator('svg').first().elementHandle();
  await page.waitForTimeout(800);expect(await hotbarIcon!.evaluate(el=>el.isConnected)).toBe(true);
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  const menu=page.getByRole('dialog',{name:'Game menu',exact:true});
  for(const name of ['Bag','Craft','Blueprints','Quests','Creatures','Stats']) {
    const tab=await openMenuTab(page,name);await expect(tab).toHaveAttribute('aria-selected','true');
    const content=page.locator(`#${await tab.getAttribute('aria-controls')}`);await expect(content).toBeVisible();
    expect(await content.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.screenshot({path:resolve(directory,`${name.toLowerCase()}.png`)});
  }
  const bounds=await menu.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(view.width+1);expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(view.height+1);
  // The Bag group reopens on its last page, Stats; the slots are on Items.
  await openMenuTab(page,'Items');
  const cell=menu.locator('.elaris-inventory-slot[data-item-kind=tool]');await cell.click();
  await expect(menu.locator('.elaris-item-backdrop')).toBeVisible();await page.screenshot({path:resolve(directory,'item-card.png')});
  await page.keyboard.press('Escape');await expect(menu).toBeVisible();
  const stable=await menu.locator('.elaris-inventory-slot').first().elementHandle();await page.waitForTimeout(1000);
  expect(await stable!.evaluate(el=>el.isConnected)).toBe(true);
  await page.keyboard.press('Escape');await expect(menu).toBeHidden();
  await expect(page.getByRole('button',{name:'Menu',exact:true})).not.toBeFocused();
  await page.evaluate(()=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world');s.state.player.x=43*16;s.state.player.y=85*16;
    s.state.gameBalance.camera.yawTenths=0;s.snapRenderPoseToState();
  });await page.waitForTimeout(900);
  await page.evaluate(()=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world');d.__renderer3d.frameWorkTimes=new d.__renderer3d.frameWorkTimes.constructor(400);
    s.frameTimes=new s.frameTimes.constructor(400);
  });
  await page.keyboard.down('d');try{await page.waitForTimeout(2500);}finally{await page.keyboard.up('d');}
  const result=await page.evaluate(()=>{
    const d=globalThis as any,s=d.__game.scene.getScene('world'),r=d.__renderer3d.getSnapshot();
    return{x:s.state.player.x/16,cpu:r.frameWork,frames:s.getPerformanceSnapshot().frameTimes};
  });expect(result.x).toBeGreaterThan(56);expect(result.cpu.p95Ms).toBeLessThan(16.67);expect(result.frames.p95Ms).toBeLessThan(33.5);
  await page.evaluate(async()=>{await(globalThis as any).__controller.saveCritical();});await reloadApp(page);await waitForDebugHandles(page);
  const saved=await page.evaluate(()=>{
    const s=(globalThis as any).__game.scene.getScene('world').state;
    return{wood:s.inventory.wood,fiber:s.inventory.fiber,equipped:s.equippedToolId,tool:s.tools.find((t:any)=>t.instanceId==='ui-preserved-axe'),
      companion:s.ownedCreatures.find((c:any)=>c.id==='ui-moss')};
  });expect(saved).toMatchObject({wood:17,fiber:23,equipped:'ui-preserved-axe',tool:{durability:17},companion:{name:'Moss',bondXp:11}});
  writeFileSync(resolve(directory,'performance.json'),JSON.stringify(result,null,2));expect(errors).toEqual([]);
});
}
