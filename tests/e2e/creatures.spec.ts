import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { openMenuTab } from './menu';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState, type SpeciesId } from '../../src/simulation/state';
import { newWildCreature } from '../../src/simulation/worldGeneration';
import { createOpeningChapter } from '../../src/content/onboarding';

/** Ordinary wildlife, outside the protected introduction and town buildings. */
async function seedEncounter(page: Page, species: SpeciesId, companion = false, weakened = false): Promise<void> {
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
  const state = createInitialState(123);
  state.onboarding = createOpeningChapter(123, true);
  state.player.x = 640;
  state.player.y = 640;
  const wild = newWildCreature('wild-e2e', species, 648, 640);
  if (weakened) wild.hp = 1;
  state.wildCreatures = [wild];
  state.resourceNodes = [];
  state.raiders = [];
  state.inventory['taming-snare'] = 10;
  state.inventoryStacks['taming-snare'] = [10];
  state.inventory.berry = 3;
  state.inventoryStacks.berry = [3];
  if (companion) {
    state.ownedCreatures.push({ id: 'companion-e2e', speciesId: 'tuftle', name: 'Moss', role: 'follow', assignment: null,
      worksiteId: null, nextWorkTick: 0, bondXp: 36, selectedBattleAbilityId: 'tuftle-heal' });
    state.battleCompanionId = 'companion-e2e';
  }
  await releaseSaveWriter(page);
  await page.evaluate(async (fixture: GameState) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots');
      const request = store.get('current');
      request.onsuccess = () => store.put({ ...request.result, state: fixture }, 'current');
      tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
    });
  }, state);
  await reloadApp(page);
  // Food and snares are used in the world, from the hotbar's Items page.
  const toggle = page.locator('[data-hotbar-page-toggle]');
  await toggle.click();
  await toggle.click();
  await expect(toggle).toHaveText('Items 3/3');
}

const hotbarItem = (page: Page, name: string) =>
  page.getByRole('toolbar', { name: 'Hotbar', exact: true }).getByRole('button', { name: new RegExp(`${name} ×`) });
const saved = async (page: Page) => await readSavedState(page) as unknown as GameState;

for (const [species, name] of [['craghopper', 'Craghopper'], ['glade-stag', 'Glade Stag']] as const) {
  test(`feeds and snares a wild ${name} in the 3D world, with no arena`, async ({ page }) => {
    await seedEncounter(page, species, species === 'craghopper');
    const tame = page.locator('[data-creature-tame]');
    await expect(tame).toBeHidden();
    await hotbarItem(page, 'Berry').click();
    // The meal is spent on this creature, and its capture chance appears.
    await expect(tame).toBeVisible();
    await expect(tame).toHaveAttribute('aria-label', new RegExp(`^${name} capture chance \\d+ percent$`));
    await expect(hotbarItem(page, 'Berry')).toHaveAccessibleName(/Berry ×2/);
    await expect.poll(async () => (await saved(page)).wildCreatures.find(wild => wild.id === 'wild-e2e')?.captureBonusBps ?? 0).toBeGreaterThan(0);
    await hotbarItem(page, 'Taming Snare').click();
    await expect(hotbarItem(page, 'Taming Snare')).toHaveAccessibleName(/Taming Snare ×9/);
    // The snare was thrown at the creature: it holds, or breaks free and counts as a miss.
    await expect.poll(async () => {
      const state = await saved(page);
      return state.ownedCreatures.some(owned => owned.speciesId === species)
        || (state.wildCreatures.find(wild => wild.id === 'wild-e2e')?.snareMisses ?? 0) === 1;
    }).toBe(true);
    await expect(page.locator('#elaris-three-canvas')).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Wild creature encounter' })).toHaveCount(0);
    if (species === 'craghopper') {
      await openMenuTab(page, 'Creatures');
      await page.getByRole('button', { name: /^Select Moss, Tuftle, currently follow/ }).click();
      await expect(page.getByRole('button', { name: /^Bramble Strike\. / })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Clear Battle Companion' })).toHaveAttribute('aria-pressed', 'true');
    }
  });
}

test('tames a weakened Tuftle, assigns Follow and Battle Companion, and restores both after reload', async ({ page }) => {
  test.setTimeout(90_000);
  await seedEncounter(page, 'tuftle', false, true);
  const snare = hotbarItem(page, 'Taming Snare');
  const tamed = async () => (await saved(page)).ownedCreatures.length === 1;
  for (let left = 9; left >= 0 && !(await tamed()); left -= 1) {
    await snare.click();
    // Each throw spends exactly one snare, and is saved before the next.
    await expect.poll(async () => (await saved(page)).inventory['taming-snare']).toBe(left);
  }
  expect((await saved(page)).ownedCreatures).toMatchObject([{ speciesId: 'tuftle' }]);
  expect((await saved(page)).wildCreatures).toEqual([]);
  await openMenuTab(page, 'Creatures');
  await expect(page.getByText('Creature roster', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Follow selected creature/ }).click();
  await page.getByRole('button', { name: 'Set as Battle Companion', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Clear Battle Companion' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Select Tuftle, Tuftle, currently follow/ })).toBeVisible();
  await releaseSaveWriter(page);
  await reloadApp(page);
  await openMenuTab(page, 'Creatures');
  await expect(page.getByRole('button', { name: /Select Tuftle, Tuftle, currently follow/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear Battle Companion' })).toHaveAttribute('aria-pressed', 'true');
});
