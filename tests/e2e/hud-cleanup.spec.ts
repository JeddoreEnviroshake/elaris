import {expect,test} from '@playwright/test';
import {openApp} from './app';

for(const viewport of [{name:'desktop',width:1440,height:1000},{name:'phone',width:390,height:844},{name:'landscape',width:844,height:390}]){
  test(`clean HUD and separated menus work on ${viewport.name}`,async({page})=>{
    test.setTimeout(120_000);
    const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    await page.setViewportSize(viewport);await openApp(page,'render=3d',60_000);
    await expect(page.locator('[data-player-xp]')).toBeHidden();
    await expect(page.locator('[data-view-toggle]')).toBeHidden();
    await expect(page.locator('[aria-label="Active quests"]')).toBeHidden();
    await expect(page.locator('[data-survival-timer]')).toBeVisible();
    await page.getByRole('button',{name:'Menu',exact:true}).click();
    const menu=page.getByRole('dialog',{name:'Game menu',exact:true});await expect(menu).toBeVisible();
    await expect(menu.getByRole('button',{name:'Admin',exact:true})).toBeVisible();
    await expect(page.locator('[data-rail-button][aria-label="Admin"]')).toBeHidden();
    const rect=await menu.boundingBox();expect(rect!.x).toBeGreaterThanOrEqual(0);expect(rect!.y).toBeGreaterThanOrEqual(0);
    expect(rect!.x+rect!.width).toBeLessThanOrEqual(viewport.width);expect(rect!.y+rect!.height).toBeLessThanOrEqual(viewport.height);
    for(const name of ['Bag','Craft','Build','Blueprints','Quests','Creatures','Character']){
      const tab=menu.getByRole('tab',{name,exact:true});await tab.click();await expect(tab).toHaveAttribute('aria-selected','true');
      const content=page.locator(`#${await tab.getAttribute('aria-controls')}`);await expect(content).toBeVisible();
      expect(await content.evaluate(element=>element.scrollWidth<=element.clientWidth+1)).toBe(true);
    }
    await menu.getByRole('tab',{name:'Craft',exact:true}).click();
    await expect(menu.locator('[data-menu-view="craft"] [aria-label="Build palette"]')).toHaveCount(0);
    await menu.getByRole('tab',{name:'Quests',exact:true}).click();
    const pin=menu.locator('[data-pin-quest]').first();
    await pin.click();await expect(menu.locator('[data-pin-quest][aria-pressed="true"]')).toHaveCount(1);
    await menu.getByRole('button',{name:'Close',exact:true}).click();await expect(menu).toBeHidden();
    const objective=page.locator('[aria-label="Active quests"]');
    await expect(objective).toBeVisible();
    await expect(objective.locator('strong')).toHaveCount(1);
    await objective.getByRole('button',{name:'Unpin quest objective'}).click();await expect(objective).toBeHidden();
    await page.keyboard.press('b');await expect(menu.getByRole('tab',{name:'Build',exact:true})).toHaveAttribute('aria-selected','true');
    await expect(menu.locator('[data-menu-view="build"]')).toBeVisible();
    await menu.getByRole('button',{name:'Admin',exact:true}).click();
    const admin=page.getByRole('dialog',{name:'Admin stat editor'});
    await expect(admin.locator('[data-view-toggle]')).toBeVisible();
    await admin.locator('[data-view-toggle]').click();await expect(admin).toBeHidden();
    await expect(menu).toBeHidden();
    await page.screenshot({path:`output/hud-first-pass-${viewport.name}.png`});
    await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();expect(errors).toEqual([]);
  });
}
