import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { CORE_CIVIC_BUILDINGS, civicBuildingTotalLays } from '../../src/content/civicBuild';
import { PROTECTION_CHAPTERS, PURIFIER_SITE, SHIELD_SITE, purifierWork } from '../../src/content/elarisProtections';

/** Screenshots kept for review under tmp/protections, whether or not the test fails. */
const shot = (_info: unknown, name: string) => `tmp/protections/${name}`;

test.beforeEach(async ({ page }) => { page.setDefaultTimeout(20_000); });

async function loadState(page: Page, state: GameState) {
  await releaseSaveWriter(page);
  await page.evaluate(async (state) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots');
      const request = store.get('current');
      request.onsuccess = () => store.put({ ...request.result, state }, 'current');
      tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
    });
  }, state);
  await reloadApp(page, 45_000);
}

/** Fallen Elaris with every resident home: the seven core shops stand. */
function reunited(): GameState {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; state.restoration.fallenAtTick = 0;
  for (const building of CORE_CIVIC_BUILDINGS) state.civic.lays[building.id] = state.civic.yourLays[building.id] = civicBuildingTotalLays(building);
  state.wildCreatures = []; state.raiders = [];
  return state;
}

test('the reunion opens the Defences quests and the walls take their first piece', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = reunited();
  // Garrick's quest is at its rebuild step; stand at the west gate worksite.
  state.restoration.protections.walls.step = 4;
  Object.assign(state.inventory, { fiber: 60, cornerstone: 2 });
  state.player.x = 66.5 * 16; state.player.y = 83.5 * 16; state.player.facing = 'up';
  await loadState(page, state);

  const action = page.locator('[data-action-button]');
  await expect(action).toContainText('Lay a piece of the walls');
  await page.screenshot({ path: shot(testInfo, 'walls-worksite.png') });
  await action.click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).civic.lays['elaris-walls']).toBe(1);
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.restoration.protections.walls.step).toBe(5);
  expect(saved.inventory.cornerstone).toBe(1);
  expect(errors).toEqual([]);
});

test('the Defences tab lists all three quests once every resident is home', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = reunited();
  // At the Great Purifier's worksite with an empty bag: the action button opens Rebuild Elaris.
  state.player.x = (purifierWork.tileX + .5) * 16; state.player.y = (purifierWork.tileY + .5) * 16; state.player.facing = 'up';
  await loadState(page, state);
  await page.screenshot({ path: shot(testInfo, 'square-cold-projects.png') });
  await page.locator('[data-action-button]').click();
  await page.getByRole('button', { name: 'Defences' }).click();
  for (const chapter of PROTECTION_CHAPTERS) await expect(page.locator(`[data-protection-quest="${chapter.id}"]`)).toContainText(chapter.title);
  await page.screenshot({ path: shot(testInfo, 'defences-tab.png') });
  expect(errors).toEqual([]);
});

test('rebuilt purifier and ward stand lit in the square', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = reunited();
  for (const chapter of PROTECTION_CHAPTERS) state.civic.lays[chapter.civicId] = state.civic.yourLays[chapter.civicId] = 4;
  // Two tiles south of each finished piece, looking at it.
  state.player.x = (PURIFIER_SITE.tileX + 1) * 16; state.player.y = (PURIFIER_SITE.tileY + PURIFIER_SITE.tilesHigh + 2) * 16; state.player.facing = 'up';
  await loadState(page, state);
  await page.screenshot({ path: shot(testInfo, 'purifier-lit.png') });
  state.player.x = (SHIELD_SITE.tileX + 1) * 16; state.player.y = (SHIELD_SITE.tileY + SHIELD_SITE.tilesHigh + 2) * 16; state.player.facing = 'up';
  await loadState(page, state);
  await page.screenshot({ path: shot(testInfo, 'ward-lit.png') });
  expect(errors).toEqual([]);
});
