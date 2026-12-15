import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState, ResourceId } from '../../src/simulation/state';
import { openMenuTab } from './menu';

type Debug = { __game: { scene: { getScene(key: string): {
  state: GameState; stickyTarget: {kind:'creature'; id:string} | null;
  syncWildCreatures():void; snapRenderPoseToState():void; refreshHudNow():void;
  performHotbarItem(resource: ResourceId):void;
} } } };
for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
  test(`quiet HUD and discovered Codex work at ${viewport.width}px`, async ({page}) => {
    test.setTimeout(120_000);
    const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.addInitScript(()=>localStorage.setItem('elaris.testViewMode','overhead'));
    await openApp(page,'render=3d',60_000);await waitForDebugHandles(page);
    await page.evaluate(async()=>{
      const scene=(globalThis as unknown as Debug).__game.scene.getScene('world'),s=scene.state;
      const path='/src/content/onboarding.ts';const {createOpeningChapter}=await import(path);
      s.onboarding=createOpeningChapter(s.seed,true);s.player.x=40*16;s.player.y=40*16;
      const template=s.wildCreatures[0]!;
      s.wildCreatures=[{...template,id:'codex-tuftle',speciesId:'tuftle',x:s.player.x+8,y:s.player.y+8,
        homeX:s.player.x+8,homeY:s.player.y+8,hp:36,maxHp:36,captureBonusBps:0,snareMisses:0,eatingUntilTick:0}];
      s.inventory.berry=4;s.inventory['scrap-iron']=4;
      s.tools.push({instanceId:'codex-bow',definitionId:'bow',durability:80,maxDurability:80,powerRank:0,speedRank:0,durabilityRank:0});
      s.equippedToolId='codex-bow';
      scene.stickyTarget={kind:'creature',id:'codex-tuftle'};
      scene.syncWildCreatures();scene.snapRenderPoseToState();scene.refreshHudNow();
    });
    await expect(page.locator('[data-creature-tame]')).toBeHidden();
    await expect(page.locator('[data-target-hint]')).toBeHidden();
    const bars = await page.evaluate(()=>{
      const scene=(globalThis as unknown as Debug).__game.scene.getScene('world');
      scene.state.player.hp-=2;scene.state.player.stamina-=2;scene.state.player.xp+=3;scene.refreshHudNow();
      return ['[data-player-health]','[data-player-stamina]','[data-player-xp]'].map(selector=>{
        const bar=document.querySelector<HTMLElement>(selector)!;
        return {right:bar.getBoundingClientRect().right,hidden:bar.getAttribute('aria-hidden')};
      });
    });
    for(const bar of bars) {expect(bar.hidden).toBe('false');expect(viewport.width-bar.right).toBeCloseTo(18,0);}
    for(const selector of ['[data-navigation-header]','[data-event-display]','[data-survival-timer]']) {
      expect(await page.locator(selector).evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    }
    await page.evaluate(()=>(globalThis as unknown as Debug).__game.scene.getScene('world').performHotbarItem('berry'));
    await expect(page.locator('[data-creature-tame]')).toBeVisible();
    await expect(page.locator('[data-target-hint]')).toBeHidden();
    await expect.poll(()=>page.evaluate(()=>(globalThis as unknown as Debug).__game.scene.getScene('world').state.codex.resources.includes('scrap-iron'))).toBe(true);
    await page.screenshot({path:`output/codex-hud-${viewport.width}.png`});
    await page.evaluate(()=>(globalThis as unknown as Debug).__game.scene.getScene('world').state.inventory['scrap-iron']=0);
    await page.getByRole('button',{name:'Menu',exact:true}).click();
    await openMenuTab(page,'Codex');
    const codex=page.locator('[aria-label="Discovery Codex"]');
    await expect(codex.locator('[data-codex-entry="scrap-iron"]')).toContainText('tempering');
    await expect(codex.locator('[data-codex-entry="ancient-alloy"]')).toHaveCount(0);
    await codex.locator('[data-codex-filter="creatures"]').click();
    await expect(codex.locator('[data-codex-entry="tuftle"]')).toContainText('Favourite food: Berry');
    expect(await codex.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.screenshot({path:`output/codex-menu-${viewport.width}.png`});
    expect(errors).toEqual([]);
  });
}
