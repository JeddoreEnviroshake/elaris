import { expect, test } from '@playwright/test';
import { openMenuTab } from './menu';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

declare global {
  interface Window {
    __nightRaidState?: GameState;
  }
}

for (const phone of [false, true]) {
  test(`ground warnings and emergence render on ${phone ? 'phone' : 'desktop'}`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    if (phone) await page.setViewportSize({ width: 390, height: 844 });
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await openApp(page, 'render=3d', 45_000); await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const raidsPath = '/src/simulation/raids.ts';
      const { advanceRaid } = await import(raidsPath);
      const scene = (globalThis as any).__game.scene.getScene('world');
      const state = scene.state as GameState;
      state.onboarding.firstThreat!.mode = 'ordinary';
      state.player.level = 8; state.restoration.fallenAtTick = 1;
      state.claimedQuestRewardIds.push('level-5'); state.completedQuestIds.push('level-5');
      state.player.x = 60.5 * 16; state.player.y = 85.5 * 16;
      state.wildCreatures = []; state.raiders = []; state.raidEmergences = [];
      state.raidCycleIndex = null; state.buildings = []; state.resourceNodes = [];
      const raid = state.gameBalance.raid;
      state.tick = (raid.safePhaseSeconds * 2 + raid.dangerPhaseSecondsByThreat.fog + raid.spawnDelaySeconds) * 60;
      advanceRaid(state);
      // Hold the warning long enough to inspect both viewport sizes reliably.
      for (const entry of state.raidEmergences!) { entry.warningAtTick = state.tick; entry.emergesAtTick = state.tick + 600; }
      // Known outdoor road positions keep visual QA clear of distant roofs.
      state.raidEmergences![0]!.x = 50.5 * 16; state.raidEmergences![0]!.y = 85.5 * 16;
      state.raidEmergences![1]!.x = 50.5 * 16; state.raidEmergences![1]!.y = 83.5 * 16;
      const first = state.raidEmergences![0]!;
      state.player.x = first.x + 4 * 16; state.player.y = first.y;
      state.player.hp = state.player.maxHp = 10_000;
      window.__nightRaidState = state;
    });
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.raidEmergenceArt.root.children.length), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect(page.locator('[data-survival-timer]')).toHaveText(/NIGHT RAID/);
    await page.screenshot({ path: testInfo.outputPath('ground-warnings.png') });
    await page.evaluate(async () => { const path = '/src/three/firstPersonView.ts'; const { firstPersonView } = await import(path); firstPersonView.setRequested('first-person'); });
    await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts'; const { firstPersonView } = await import(path);
      firstPersonView.look.yawDegrees = 90; firstPersonView.look.pitchDegrees = -15;
    });
    await page.screenshot({ path: testInfo.outputPath('first-person-warning.png') });
    await page.evaluate(async () => { const path = '/src/three/firstPersonView.ts'; const { firstPersonView } = await import(path); firstPersonView.setRequested('overhead'); });
    const expected = await page.evaluate(async () => {
      const raidsPath = '/src/simulation/raids.ts'; const { advanceRaid } = await import(raidsPath);
      const state = window.__nightRaidState!;
      const total = state.raidEmergences!.length;
      const due = state.tick + 1;
      state.raidEmergences!.forEach((entry, i) => { entry.emergesAtTick = i < 2 ? due : due + 600; });
      state.tick = due; advanceRaid(state);
      return { total, alive: state.raiders.length, pending: state.raidEmergences!.length };
    });
    expect(expected.alive).toBe(2); expect(expected.pending).toBe(expected.total - 2);
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().raiderRigs), { timeout: 30_000 }).toBe(2);
    await page.screenshot({ path: testInfo.outputPath('emerged-raiders.png') });
    expect(errors).toEqual([]);
  });
}

for (const width of [1280, 390]) {
  test(`homestead defense reward and purchase at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 844 });
    await openApp(page, '', 45_000);
    await waitForDebugHandles(page);
    await page.evaluate(() => {
      const scene = (globalThis as any).__game.scene.getScene('world');
      const state = scene.state as GameState;
      state.onboarding.firstThreat!.mode = 'ordinary';
      state.tick = (state.gameBalance.raid.safePhaseSeconds + state.gameBalance.raid.dangerPhaseSecondsByThreat.fog + 1) * 60;
      state.homesteadDefense = { fragments: 11, streak: 1, owned: [],
        last: { cycle: 0, area: '1,0', left: false, kills: 4, total: 4, turret: 2, companion: 1,
          lost: 0, stars: 3, coins: 20, xp: 40, fragments: 4 } };
      scene.refreshHudNow();
    });
    await expect(page.getByText(/Homestead held/).first()).toBeVisible();
    await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
    await openMenuTab(page, 'Stats');
    const heading = page.locator('summary').filter({ hasText: 'Homestead defense' });
    await heading.click();
    await expect(page.getByText(/No exposed purified room/)).toBeVisible();
    const walls = page.getByRole('button', { name: /Reinforced walls/ });
    await walls.click();
    await expect(walls).toBeDisabled();
    await expect(walls).toContainText('Owned');
    await expect(heading).toContainText('· 1 Hollow Fragment');
    const trade = page.getByRole('button',{name:'Trade 1 Hollow Fragment for 6 arrows'});
    await trade.click();
    await expect(trade).toBeDisabled();
    await expect(heading).toContainText('· 0 Hollow Fragments');
  });
}

for (const width of [1280,390]) {
  test(`fortify a post and prepare a siege at ${width}px`, async ({page}) => {
    test.setTimeout(120000);
    await page.setViewportSize({width,height:844});
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page,'',45000);
    await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const path = '/src/simulation/creatureAcquisition.ts';
      const { acquireWildCreature } = await import(path);
      const scene = (globalThis as any).__game.scene.getScene('world');
      const s = scene.state as GameState;
      s.onboarding.firstThreat!.mode = 'ordinary';
      s.tick = (s.gameBalance.raid.safePhaseSeconds + s.gameBalance.raid.dangerPhaseSecondsByThreat.fog + 1)*60;
      s.buildings.push({id:'defense-test',definitionId:'wood-wall',tileX:Math.floor(s.player.x/16)+2,
        tileY:Math.floor(s.player.y/16),boundaryEdge:'north'});
      s.inventory.wood = 10;
      s.inventory['iron-ingot'] = 2;
      s.homesteadDefense = {wins:9,streak:0,fragments:0,owned:[]};
      acquireWildCreature(s,s.wildCreatures[0]);
      scene.refreshHudNow();
    });
    await openMenuTab(page,'Stats');
    await page.locator('summary').filter({hasText:'Homestead defense'}).click();
    await page.getByLabel('Nearby structure',{exact:true}).selectOption('defense-test');
    await page.getByRole('button',{name:/Install · 6 wood/}).click();
    await page.getByRole('button',{name:'Show turret coverage'}).click();
    await page.getByRole('button',{name:/Accept here/}).click();
    await page.getByLabel('Defense duty',{exact:true}).selectOption('patrol');
    await page.getByRole('button',{name:'Assign to selected structure'}).click();
    const defender = await page.getByLabel('Defender',{exact:true}).locator('option:checked').innerText();
    await expect(page.getByRole('button',{name:'Recall '+defender.split(' · ')[0],exact:true})).toBeVisible();
    expect(await page.evaluate(() => {
      const s = (globalThis as any).__game.scene.getScene('world').state as GameState;
      return [s.buildings.find(b=>b.id==='defense-test')?.fitting,s.homesteadDefense?.coverage,
        s.homesteadDefense?.readyArea===s.currentArea.key,s.ownedCreatures.some(c=>c.guard?.duty==='patrol')];
    })).toEqual(['spikes',true,true,true]);
    expect(errors).toEqual([]);
  });
}

for (const phone of [false,true]) test.describe(phone ? 'touch defense' : 'desktop defense', () => {
  test.use({hasTouch:phone,viewport:phone ? {width:390,height:844} : {width:1280,height:844}});
  test('from shelter to first trophy and remote supplies', async ({page}) => {
    test.setTimeout(100000);
    page.setDefaultTimeout(10000);
    const errors: string[] = [];
    page.on('pageerror',e=>errors.push(e.message));
    await openApp(page,'',45000);
    await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const helper = '/tests/unit/helpers/buildings.ts', areaPath = '/src/simulation/areas.ts';
      const raidPath = '/src/simulation/raids.ts', cyclePath = '/src/simulation/survivalCycle.ts';
      const { enclosedEnvironment } = await import(helper);
      const { enterWorldArea } = await import(areaPath);
      const { resolveAbsentBaseRaids, advanceRaid, damageRaider } = await import(raidPath);
      const { survivalSchedule } = await import(cyclePath);
      const scene = (globalThis as any).__game.scene.getScene('world');
      const s = scene.state as GameState;
      s.onboarding.firstThreat!.mode='ordinary';
      s.buildings = enclosedEnvironment(10,10,3,2);
      s.buildings.push({id:'purifier',definitionId:'air-purifier',tileX:11,tileY:10},
        {id:'chest',definitionId:'field-cache',tileX:12,tileY:12},
        {id:'gun',definitionId:'turret',tileX:10,tileY:11,turret:{ammo:40,nextFireTick:0}});
      s.gameBalance.defense.turretDamage = 999;
      s.gameBalance.defense.roamersPerArea = 0;
      s.gameBalance.raid.waveMaxSize = 4;
      enterWorldArea(s,1,0);
      resolveAbsentBaseRaids(s,1);
      enterWorldArea(s,0,0);
      for (const b of s.buildings) { b.tileX += 38; b.tileY += 71; }
      s.player.x=50.5*16; s.player.y=85.5*16;
      scene.gridMovement.lastSafe = null;
      scene.gridMovement.grounded = true;
      s.inventory.cornerstone = 1;
      s.unlockedMagic = ['fireball'];
      s.resourceNodes=[]; s.wildCreatures=[]; s.raiders=[];
      s.tick=0;
      // Drive nine real settlements without waiting through intervening fog and storm cycles.
      for (let i=0;i<9;i++) {
        do {
          s.tick += 60;
          if (!Number.isFinite(s.tick) || s.tick > 5000000) throw new Error('Raid clock failed to advance');
        } while (survivalSchedule(s).threat!=='raid' || survivalSchedule(s).phase!=='danger');
        s.tick += 60*s.gameBalance.raid.spawnDelaySeconds;
        advanceRaid(s);
        if (!s.raidEmergences?.length) throw new Error('Missing wave at '+s.tick);
        s.tick = Math.max(...s.raidEmergences!.map(e=>e.emergesAtTick));
        advanceRaid(s);
        for(const enemy of [...s.raiders]) damageRaider(s,enemy,99999);
        const timer = survivalSchedule(s);
        s.tick += timer.dangerDurationTicks-timer.dangerElapsedTicks;
        advanceRaid(s);
      }
      scene.refreshHudNow();
    });
    await page.getByRole('button',{name:'Dismiss',exact:true}).click();
    await openMenuTab(page,'Stats');
    const heading = page.locator('summary').filter({hasText:'Homestead defense'});
    await heading.click();
    const location = page.getByLabel('Nearby structure',{exact:true});
    await location.selectOption('chest');
    await page.getByRole('button',{name:'Collect defense rewards',exact:true}).click();
    await expect(page.getByText(/Collected 4 arrows and 1 fragment/).first()).toBeVisible();
    await page.getByRole('button',{name:'Supply arrows and repair wood'}).click();
    await location.selectOption('gun');
    await page.getByRole('button',{name:/Install Elarium tower/}).click();
    await page.getByRole('button',{name:/Accept here/}).click();
    await page.evaluate(async () => {
      const raidPath = '/src/simulation/raids.ts', cyclePath = '/src/simulation/survivalCycle.ts';
      const { advanceRaid, damageRaider } = await import(raidPath);
      const { survivalSchedule } = await import(cyclePath);
      const scene = (globalThis as any).__game.scene.getScene('world');
      const s = scene.state as GameState;
      do {
          s.tick += 60;
          if (!Number.isFinite(s.tick) || s.tick > 5000000) throw new Error('Raid clock failed to advance');
        } while (survivalSchedule(s).threat!=='raid' || survivalSchedule(s).phase!=='danger');
      s.tick += 60*s.gameBalance.raid.spawnDelaySeconds;
      advanceRaid(s);
      if (!s.raidEmergences?.length) throw new Error('Missing wave at '+s.tick);
        s.tick = Math.max(...s.raidEmergences!.map(e=>e.emergesAtTick));
      advanceRaid(s);
      for(const enemy of [...s.raiders]) damageRaider(s,enemy,99999);
      const timer = survivalSchedule(s);
      s.tick += timer.dangerDurationTicks-timer.dangerElapsedTicks;
      advanceRaid(s);
      scene.refreshHudNow();
    });
    await location.selectOption('boundary-7');
    await page.getByLabel('Decoration',{exact:true}).selectOption('commander');
    await page.getByRole('button',{name:'Preview decoration'}).click();
    await page.getByRole('button',{name:'Place decoration'}).click();
    await expect(page.getByText(/Decorations · Displayed in/)).toBeVisible();
    expect(await page.evaluate(() => {
      const s = (globalThis as any).__game.scene.getScene('world').state as GameState;
      return [s.buildings.find(b=>b.id==='gun')?.fitting,s.buildings.find(b=>b.id==='chest')?.defenseSupply,
        s.homesteadDefense?.wins,s.homesteadDefense?.displays?.[0]?.honor];
    })).toEqual(['tower',true,10,'commander']);
    await page.locator('.elaris-menu-close').click();
    await expect.poll(() => page.evaluate(() => {
      const root = (globalThis as any).__renderer3d.raidEmergenceArt.root;
      return !!root.getObjectByName('display-commander-boundary-7') && !!root.getObjectByName('tower-gun');
    })).toBe(true);
    expect(errors).toEqual([]);
  });
});
