import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { adminCategory, openAdmin, openMenuTab } from './menu';
import { readSavedState, releaseSaveWriter } from './save';
import { INVENTORY_SLOTS } from '../../src/config/balance';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { EQUIPMENT, EQUIPMENT_SLOTS, equipmentDefinition } from '../../src/content/equipment';
import { enterWorldArea } from '../../src/simulation/areas';
import { liveAreaSites } from '../../src/simulation/sites';

async function view(page: Page, mode: 'overhead' | 'first-person') {
  await page.evaluate(async mode => {
    const path = '/src/three/firstPersonView.ts';
    const controller = (await import(/* @vite-ignore */ path)).firstPersonView;
    controller.setRequested(mode);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, mode);
}

test('searches a strongbox, equips its find, wears all 18 designs and preserves the outfit on reload', async ({ page }, info) => {
  test.setTimeout(240000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const state = createInitialState(2024); state.onboarding = createOpeningChapter(state.seed, true);
  enterWorldArea(state, 1, 0); state.raiders = []; state.wildCreatures = [];
  state.gameBalance.defense.roamersPerArea = 0; state.gameBalance.outlands.guardsPerSite = 0;
  state.respawnProtectionUntilTick = 100000;
  const site = liveAreaSites(state)[0]!, box = site.containers.at(-1)!;
  state.player.x = box.x; state.player.y = box.y;
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world'); Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null; scene.gridMovement.grounded = true; scene.onCriticalChanged();
  }, state);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.areaKey === '1,0' && !(globalThis as any).__renderer3d.areaPreparing, undefined, { timeout: 45000 });
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText(/Search strongbox/i); await action.click();
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.equipment.length), { timeout: 20000 }).toBe(1);
  const found = await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.equipment[0].definitionId) as string;
  const definition = equipmentDefinition(found);
  await openMenuTab(page, 'Bag');
  await page.getByRole('button', { name: new RegExp(`^${definition.name},`) }).click();
  const gear = page.locator('[aria-label="Equipment"]');
  await gear.getByRole('button', { name: `Equip ${definition.name}`, exact: true }).click();
  await expect(gear.locator(`[data-equipment-slot="${definition.slot}"]`)).toContainText(definition.name);
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(slot => (globalThis as any).__renderer3d.playerRig.root.userData.equipment?.[slot], definition.slot)).toBe(found);
  await openMenuTab(page, 'Equipment');
  await expect(gear.locator(`[data-equipment-slot="${definition.slot}"]`)).toContainText(definition.name);
  await page.screenshot({ path: info.outputPath('cache-find-equipped.png') });

  // Fixtures supply the remaining authored pieces; every equip below uses actual controls.
  await page.evaluate(definitions => {
    const scene = (globalThis as any).__game.scene.getScene('world'), state = scene.state;
    for (const item of definitions) if (!state.equipment.some((owned: any) => owned.definitionId === item.id)) state.equipment.push({ instanceId: `equipment-${state.nextEntityId++}`, definitionId: item.id });
    scene.onCriticalChanged(); scene.refreshHudNow();
  }, EQUIPMENT.filter(item => !item.crafted));
  for (const style of ['armour', 'scout', 'arcane'] as const) {
    for (const slot of EQUIPMENT_SLOTS) {
      const item = EQUIPMENT.find(item => item.style === style && item.slot === slot)!;
      await gear.locator(`[data-equipment-slot="${slot}"]`).click();
      const equip = gear.getByRole('button', { name: `Equip ${item.name}`, exact: true });
      if (await equip.count()) { await expect(gear.locator('[data-equipment-comparison]').first()).toBeVisible(); await equip.click(); }
      await expect(gear.locator(`[data-equipment-slot="${slot}"]`)).toContainText(item.name);
    }
    await page.screenshot({ path: info.outputPath(`${style}-equipment-menu.png`) });
    await page.keyboard.press('Escape'); await view(page, 'overhead');
    for (const slot of EQUIPMENT_SLOTS) await expect.poll(() => page.evaluate(slot => (globalThis as any).__renderer3d.playerRig.root.userData.equipment?.[slot], slot)).toBe(EQUIPMENT.find(item => item.style === style && item.slot === slot)!.id);
    await page.screenshot({ path: info.outputPath(`${style}-world-character.png`) });
    await view(page, 'first-person');
    const gloves = EQUIPMENT.find(item => item.style === style && item.slot === 'gloves')!.id;
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.firstPersonHands.root.userData.equipment?.gloves)).toBe(gloves);
    await page.screenshot({ path: info.outputPath(`${style}-first-person-gloves.png`) });
    await view(page, 'overhead'); await openMenuTab(page, 'Equipment');
  }
  await gear.locator('[data-equipment-slot="cloak"]').click();
  await page.evaluate(async capacity => {
    const scene = (globalThis as any).__game.scene.getScene('world'), state = scene.state;
    const path = '/src/simulation/gameplayCommands.ts';
    const commands = await import(/* @vite-ignore */ path);
    while (commands.usedInventorySlots(state) < capacity) state.equipment.push({ instanceId: `filler-${state.nextEntityId++}`, definitionId: 'salvager-gloves' });
    scene.refreshHudNow();
  }, INVENTORY_SLOTS);
  await gear.getByRole('button', { name: 'Drop Starwoven Cloak', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(action).toHaveText('Pick up Starwoven Cloak'); await action.click();
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.equipmentDrops.length)).toBe(1);
  // The strongbox's other loot can leave the Bag over its limit, so give up
  // spare pieces until exactly one slot is free.
  await page.evaluate(async capacity => {
    const scene = (globalThis as any).__game.scene.getScene('world'), state = scene.state;
    const commandsPath = '/src/simulation/gameplayCommands.ts', equipmentPath = '/src/simulation/equipment.ts';
    const [commands, worn] = await Promise.all([import(/* @vite-ignore */ commandsPath), import(/* @vite-ignore */ equipmentPath)]);
    while (commands.usedInventorySlots(state) >= capacity) {
      const spare = worn.spareEquipment(state).at(-1);
      state.equipment = state.equipment.filter((item: any) => item !== spare);
    }
    scene.refreshHudNow();
  }, INVENTORY_SLOTS);
  await expect(action).toHaveText('Pick up Starwoven Cloak'); await action.click();
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.equipmentDrops.length)).toBe(0);
  await openMenuTab(page, 'Equipment'); await gear.locator('[data-equipment-slot="cloak"]').click();
  await gear.getByRole('button', { name: 'Equip Starwoven Cloak', exact: true }).click();
  const before = await page.evaluate(() => {
    const s = (globalThis as any).__game.scene.getScene('world').state;
    return { equipped: s.equippedEquipment, maxHp: s.player.maxHp, maxMana: s.player.maxMana, maxStamina: s.player.maxStamina };
  });
  await releaseSaveWriter(page); await reloadApp(page, 45000); await waitForDebugHandles(page);
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.equippedEquipment).toEqual(before.equipped);
  expect([saved.player.maxHp, saved.player.maxMana, saved.player.maxStamina]).toEqual([before.maxHp, before.maxMana, before.maxStamina]);
  await openMenuTab(page, 'Equipment'); await expect(gear.locator('[data-equipment-totals]')).toContainText('Equipment bonuses');
  await expect(gear.getByRole('button', { name: 'Remove Arcanist’s Circlet', exact: true })).toBeVisible();
  await gear.getByRole('button', { name: 'Remove Arcanist’s Circlet', exact: true }).click();
  await expect(gear.locator('[data-equipment-slot="head"]')).toContainText('Empty');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.playerRig.root.getObjectByName('warden.default-hood').visible)).toBe(true);
  expect(errors).toEqual([]);
});

test('renders the three complete outfits for visual review', async ({ page }, info) => {
  await page.setViewportSize({ width: 1000, height: 620 });
  await page.goto('/?localBalance=1');
  await page.evaluate(async definitions => {
    const threePath = '/node_modules/three/build/three.module.js', rigPath = '/src/three/characterRigs.ts';
    const [THREE, { createPlayerRig }] = await Promise.all([import(/* @vite-ignore */ threePath), import(/* @vite-ignore */ rigPath)]);
    const host = document.createElement('div'); host.id = 'equipment-gallery';
    Object.assign(host.style, { position: 'fixed', inset: '0', zIndex: '99999', background: '#14251f', color: '#e4d9af' });
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(1000, 620); renderer.setPixelRatio(1);
    renderer.setClearColor(0x253c34); host.append(renderer.domElement); document.body.append(host);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-4.2,4.2,2.5,-2.5,.1,25); camera.position.set(0,2.9,7); camera.lookAt(0,.9,0);
    scene.add(new THREE.HemisphereLight(0xfff2d5,0x445448,2.5));
    const sun = new THREE.DirectionalLight(0xffedce,3); sun.position.set(-3,5,4); scene.add(sun);
    for (const [index,style] of ['armour','scout','arcane'].entries()) {
      const rig = createPlayerRig(); rig.setEquipment(Object.fromEntries(definitions.filter(item => item.style === style).map(item => [item.slot,item.id])));
      rig.root.position.x = (index - 1) * 2.7; rig.root.rotation.y = index === 0 ? .22 : index === 2 ? -.22 : .10;
      rig.animate(0,'idle',true); scene.add(rig.root);
      const label = document.createElement('div'); label.textContent = ['Protection','Exploration','Magic'][index]!;
      Object.assign(label.style,{ position:'absolute', top:'79%', left:`${index*32 + 2}%`, width:'32%', textAlign:'center',font:'600 22px Georgia, serif' }); host.append(label);
    }
    renderer.render(scene,camera);
  }, EQUIPMENT.filter(item => !item.crafted));
  await expect(page.locator('#equipment-gallery')).toBeVisible();
  await page.screenshot({ path: info.outputPath('three-complete-outfits.png') });
});

test('crafts a cloth piece on the Bag\'s Equipment tab and wears it', async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  await page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.state.inventory.fiber = 12; scene.onCriticalChanged(); scene.refreshHudNow();
  });
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await openMenuTab(page, 'Bag');
  const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });
  const subtabs = await menu.locator('[data-menu-tab]:visible > span:not([data-tab-badge])').allTextContents();
  expect(subtabs.map(text => text.trim()).filter(Boolean)).toEqual(['Items', 'Equipment', 'Stats']);
  await openMenuTab(page, 'Equipment');
  const craft = page.getByRole('group', { name: 'Craft equipment' });
  await expect(craft.locator('[data-equipment-recipe]')).toHaveCount(6);
  await expect(craft.locator('[data-equipment-recipe="cloth-tunic"]')).toContainText('12/10 fiber');
  await expect(craft.getByRole('button', { name: 'Craft Cloth Hood', exact: true })).toBeEnabled();
  await page.screenshot({ path: info.outputPath('equipment-tab.png') });
  await craft.getByRole('button', { name: 'Craft Cloth Tunic', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.equipment.map((item: any) => item.definitionId))).toEqual(['cloth-tunic']);
  await expect(craft.locator('[data-equipment-recipe="cloth-tunic"]')).toContainText('2/10 fiber');
  await expect(craft.getByRole('button', { name: 'Craft Cloth Tunic', exact: true })).toBeDisabled();
  const gear = page.locator('[aria-label="Equipment"]');
  await gear.locator('[data-equipment-slot="chest"]').click();
  await gear.getByRole('button', { name: 'Equip Cloth Tunic', exact: true }).click();
  await expect(gear.locator('[data-equipment-slot="chest"]')).toContainText('Cloth Tunic');
  await page.screenshot({ path: info.outputPath('equipment-crafted.png') });
  await openMenuTab(page, 'Stats');
  await expect(page.locator('[aria-label="Character stats"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Admin Balance lists every equipment piece, and tuned bonuses reach the Equipment tab', async ({ page }, info) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await openAdmin(page);
  const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
  await admin.getByRole('tab', { name: 'Balance' }).click();
  await adminCategory(page, 'Gear');
  await expect(admin.locator('[data-admin-equipment]')).toHaveCount(EQUIPMENT.length);
  const hood = admin.locator('[data-admin-equipment="cloth-hood"]');
  await hood.locator('summary').click();
  await expect(hood.getByLabel('Physical protection', { exact: true })).toHaveValue('1');
  await expect(hood.getByLabel('Fiber', { exact: true })).toHaveValue('6');
  await hood.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('admin-equipment.png') });
  await admin.getByRole('button', { name: 'Close', exact: true }).click();

  // Publishing needs a Firebase sign-in, so apply the tuned document the way a loaded revision lands.
  await page.evaluate(async () => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const path = '/src/simulation/admin.ts';
    const admin = await import(/* @vite-ignore */ path);
    const balance = structuredClone(scene.state.gameBalance);
    balance.equipment['cloth-hood'].bonuses.armour = 3; balance.equipment['cloth-hood'].bonuses.maxMana = 7;
    balance.equipment['cloth-hood'].craftCost.fiber = 2;
    if (!admin.applyGameBalance(scene.state, balance).ok) throw new Error('balance rejected');
    scene.state.inventory.fiber = 2; scene.refreshHudNow();
  });
  await openMenuTab(page, 'Equipment');
  const recipe = page.locator('[data-equipment-recipe="cloth-hood"]');
  await expect(recipe).toContainText('+3 Physical protection · +7 Maximum mana');
  await expect(recipe).toContainText('2/2 fiber');
  await recipe.getByRole('button', { name: 'Craft Cloth Hood' }).click();
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.inventory.fiber)).toBe(0);
  expect(errors).toEqual([]);
});
