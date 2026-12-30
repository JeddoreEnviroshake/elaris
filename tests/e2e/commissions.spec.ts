import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { hotspotTile } from './places';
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

test('Bram\'s board takes a Deliver commission and pays it on report', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 3;
  // Enough of every salvage a level-0 Deliver may ask for.
  Object.assign(state.inventory, { 'scrap-iron': 6, clockwork: 2, lens: 1, 'arcane-dust': 2 });
  const counter = hotspotTile('0,0', 'tavern', 'bram-service');
  state.player.x = Math.round(counter.x * 16); state.player.y = Math.round(counter.y * 16);
  state.wildCreatures = []; state.raiders = []; await loadState(page, state);

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Talk to Bram'); await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Bram' });
  await dialogue.getByRole('button', { name: /Show me what you have|Show me your services/ }).click();
  const overlay = page.locator('[data-ui-panel="npc-service-overlay"]');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('[data-offer-id="commission-standing"]')).toContainText('standing 0 (tier 0)');
  const deliver = overlay.locator('[data-offer-id^="commission-offer-"]', { hasText: 'Deliver' });
  await expect(deliver).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('bram-board.png') });
  await deliver.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).commissions.active.length).toBe(1);

  const active = overlay.locator('[data-offer-id^="commission-active-"]');
  await expect(active).toContainText('Ready · report to a board');
  await active.getByRole('button', { name: 'Report' }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).commissions.completed).toBe(1);
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.commissions.standing).toBe(1);
  expect(saved.coins).toBeGreaterThan(state.coins);
  await page.screenshot({ path: testInfo.outputPath('bram-board-after.png') });
  expect(errors).toEqual([]);
});
