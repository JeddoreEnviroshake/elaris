import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { MARA_OLD_FORGE, MARA_REFUGE } from '../../src/content/restoration';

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

/** Travel fixtures skip the long walk; every quest event uses real game controls. */
async function travel(page: Page, target: typeof MARA_REFUGE | typeof MARA_OLD_FORGE) {
  await releaseSaveWriter(page);
  const state = await readSavedState(page) as unknown as GameState;
  const [x, y] = target.areaKey.split(',').map(Number);
  expect(enterWorldArea(state, x!, y!)).toBe(true);
  state.player.x = (target.tileX + .5) * 16; state.player.y = (target.tileY + .5) * 16;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
}

async function expectStage(page: Page, stage: string) {
  await expect.poll(async () => ((await readSavedState(page)) as unknown as GameState)?.restoration?.maraStage).toBe(stage);
}

test('Mara’s quests restore her forge, survive reloads, and bring her home', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const errors: string[] = []; page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = createInitialState(415); state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8; state.inventory['iron-ore'] = 3; state.inventory.wood = 12; state.inventory.stone = 8;
  enterWorldArea(state, -3, 0); state.player.x = 79.5 * 16; state.player.y = 73.5 * 16;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Talk to Mara'); await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Mara' });
  await dialogue.getByRole('button', { name: /I’ll help you rebuild/ }).click();
  await expectStage(page, 'tools'); await page.keyboard.press('Escape');

  await travel(page, MARA_OLD_FORGE);
  await expect(action).toHaveText('Rebuild Elaris'); await action.click();
  const guide = page.locator('[aria-label="Rebuilding Elaris with Mara"]');
  await guide.getByRole('button', { name: 'Recover Mara’s tool roll', exact: true }).click();
  await expectStage(page, 'fittings');
  await expect(guide).toContainText('tool roll is secured');

  await travel(page, MARA_REFUGE); await expect(action).toHaveText('Talk to Mara'); await action.click();
  await dialogue.getByRole('button', { name: /Forge replacement fittings/ }).click();
  await expectStage(page, 'rebuild'); await page.keyboard.press('Escape');
  await travel(page, MARA_OLD_FORGE); await action.click();
  await guide.getByRole('button', { name: /Repair frame and hearth/ }).click();
  await expectStage(page, 'hearth');
  await page.keyboard.press('Escape');
  await releaseSaveWriter(page); await reloadApp(page, 45_000);
  await expect(action).toHaveText('Rebuild Elaris'); await action.click();
  await expect(guide).toContainText('costs no further materials');
  await page.screenshot({ path: testInfo.outputPath('forge-repair-journal.png') });
  await guide.getByRole('button', { name: 'Install fittings and welcome Mara home', exact: true }).click();
  await expectStage(page, 'returned');
  await expect(guide).toContainText('Mara is home');
  const completed = await readSavedState(page) as unknown as GameState;
  expect(completed.inventory.wood).toBe(0); expect(completed.inventory.stone).toBe(0); expect(completed.inventory['iron-ore']).toBe(0);
  await page.keyboard.press('Escape');
  await page.screenshot({ path: testInfo.outputPath('forge-restored.png') });
  await releaseSaveWriter(page); await reloadApp(page, 45_000); await expectStage(page, 'returned');

  // Reload inside Mara's restored room and use her reopened service.
  await releaseSaveWriter(page);
  const home = await readSavedState(page) as unknown as GameState;
  home.player.x = 75.5 * 16; home.player.y = 77.5 * 16;
  await loadState(page, home);
  await expect(action).toHaveText('Talk to Mara'); await action.click();
  await expect(dialogue).toContainText('one familiar sound');
  await dialogue.getByRole('button', { name: /Let me see your tools/ }).click();
  await expect(page.locator('[data-ui-panel="npc-service-overlay"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the first-person action opens Mara’s worksite without gathering a resource', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = createInitialState(415); state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8; state.restoration = { fallenAtTick: 0, maraStage: 'tools' };
  state.player.x = 76.5 * 16; state.player.y = 80.5 * 16;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
  await page.getByRole('button', { name: 'First person', exact: true }).click();
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Rebuild Elaris');
  await action.click();
  const guide = page.locator('[aria-label="Rebuilding Elaris with Mara"]');
  await guide.getByRole('button', { name: 'Recover Mara’s tool roll', exact: true }).click();
  await expectStage(page, 'fittings');
  await expect(guide).toContainText('Mara’s initials are stitched inside');
});
