import {expect,test} from '@playwright/test';
import {openApp} from './app';

for(const viewport of [{name:'desktop',width:1440,height:1000},{name:'phone',width:390,height:844},{name:'landscape',width:844,height:390}]){
  test(`clean HUD and separated menus work on ${viewport.name}`,async({page})=>{
    test.setTimeout(120_000);
    const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    // First person is the standard view; skip the harness's overhead fixture.
    await page.addInitScript(()=>localStorage.setItem('elaris.testViewMode','first-person'));
    await page.setViewportSize(viewport);await openApp(page,'render=3d',60_000);
    await expect(page.locator('[data-player-xp]')).toBeHidden();
    await expect(page.locator('[data-view-toggle]')).toBeHidden();
    await expect(page.locator('[aria-label="Active quests"]')).toBeHidden();
    await expect(page.locator('[data-survival-timer]')).toBeVisible();
    await expect(page.locator('[data-coin-score]')).toHaveCount(0);
    const map=page.getByRole('button',{name:'Open full-screen map',exact:true});
    await expect(map).toBeVisible();await expect(page.locator('[data-map-toggle]')).toHaveCount(0);
    await map.click();
    const atlas=page.locator('[data-world-map-overlay]');await expect(atlas).toBeVisible();
    const atlasRect=await atlas.locator('[role="dialog"]').boundingBox();
    expect(atlasRect!.width).toBeCloseTo(viewport.width,0);expect(atlasRect!.height).toBeCloseTo(viewport.height,0);
    await page.getByRole('button',{name:'Close large map',exact:true}).click();
    await page.getByRole('button',{name:'Menu',exact:true}).click();
    const menu=page.getByRole('dialog',{name:'Game menu',exact:true});await expect(menu).toBeVisible();
    const gold=menu.locator('[data-menu-gold]');await expect(gold).toBeVisible();await expect(gold).toContainText('Gold');
    expect(await gold.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
    await page.screenshot({path:`output/hud-menu-${viewport.name}.png`});
    await expect(menu.getByRole('button',{name:'Admin',exact:true})).toBeVisible();
    await expect(page.locator('[data-rail-button][aria-label="Admin"]')).toBeHidden();
    const rect=await menu.boundingBox();expect(rect!.x).toBeGreaterThanOrEqual(0);expect(rect!.y).toBeGreaterThanOrEqual(0);
    expect(rect!.x+rect!.width).toBeLessThanOrEqual(viewport.width);expect(rect!.y+rect!.height).toBeLessThanOrEqual(viewport.height);
    for(const name of ['Bag','Craft','Build','Blueprints','Quests','Creatures','Codex','Character']){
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
    // First person is the standard view: Admin offers no overhead switch.
    await expect(admin.locator('[data-view-toggle]')).toHaveCount(0);
    await admin.getByRole('button',{name:'Close',exact:true}).click();await expect(admin).toBeHidden();
    await expect(menu).toBeHidden();
    await expect(page.locator('[data-compass-strip]')).toBeVisible();
    expect(await page.locator('[data-navigation-header]').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    expect(await page.locator('[data-event-display]').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
    const geometry=await page.evaluate(()=>{
      const rect=(selector:string)=>{const r=document.querySelector<HTMLElement>(selector)!.getBoundingClientRect();return {left:r.left,top:r.top,bottom:r.bottom,right:r.right,height:r.height};};
      return {menu:rect('[data-gameplay-menu-button]'),event:rect('[data-event-display]'),compass:rect('[data-compass-strip]'),
        map:rect('[data-world-map-frame]'),hotbar:rect('[data-hotbar-dock]'),action:rect('[data-action-button]'),pad:rect('[data-dpad-base]')};
    });
    expect(geometry.menu.top).toBeLessThan(20);
    expect(viewport.width-geometry.menu.right).toBeCloseTo(18,0);
    expect((geometry.event.left+geometry.event.right)/2).toBeCloseTo(viewport.width/2,0);
    expect((geometry.compass.left+geometry.compass.right)/2).toBeCloseTo(viewport.width/2,0);
    expect(geometry.compass.height).toBeLessThanOrEqual(20);expect(geometry.compass.bottom).toBeLessThan(geometry.event.top);
    if(viewport.name==='phone'){
      expect(geometry.map.top).toBeGreaterThan(geometry.event.bottom);
      expect(viewport.height-geometry.hotbar.bottom).toBeLessThan(16);
      expect(geometry.pad.bottom).toBeLessThan(geometry.hotbar.top);expect(geometry.action.bottom).toBeLessThan(geometry.hotbar.top);
    }
    await page.screenshot({path:`output/hud-navigation-${viewport.name}.png`});
    await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeVisible();expect(errors).toEqual([]);
  });
}
