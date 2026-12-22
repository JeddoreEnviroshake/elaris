import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { openMenuTab } from './menu';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';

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

test('a rising market takes its next stage from the Rebuild Elaris town view', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; state.restoration.fallenAtTick = 0;
  // Two stages already laid: the market is drawn rising, clipped, under scaffolding.
  state.civic.lays.market = 2; state.civic.yourLays.market = 2;
  Object.assign(state.inventory, { wood: 60, stone: 60, fiber: 60, cornerstone: 2 });
  // Just north of the market's outline, facing it.
  state.player.x = 82.5 * 16; state.player.y = 90.4 * 16; state.player.facing = 'down';
  state.wildCreatures = []; state.raiders = []; await loadState(page, state);

  const action = page.locator('[data-action-button]');
  // The bag covers the stage, so one tap would lay it; the town view is opened from the Menu instead.
  await expect(action).toHaveText('Lay: Frame the stalls');
  await page.screenshot({ path: testInfo.outputPath('market-rising.png') });
  await openMenuTab(page, 'Rebuild Elaris');
  const market = page.locator('[data-civic-building="market"]');
  await expect(market).toContainText('2/4');
  await expect(market).toContainText('60/30 wood + 2/1 Elarium');
  await market.getByRole('button', { name: 'Lay: Frame the stalls' }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).civic.lays.market).toBe(3);
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.inventory.wood).toBe(30); expect(saved.inventory.cornerstone).toBe(1);
  await expect(market).toContainText('Mortar setting');
  await page.screenshot({ path: testInfo.outputPath('market-after-lay.png') });
  expect(errors).toEqual([]);
});
