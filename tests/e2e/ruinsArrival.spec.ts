import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { RUINS_ARRIVAL_DONE, RUINS_ARRIVAL_STEPS } from '../../src/content/ruinsArrival';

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

/** Travel fixtures skip the walk; every step itself uses the real action button. */
async function travel(page: Page, tileX: number, tileY: number, facing: GameState['player']['facing']) {
  await releaseSaveWriter(page);
  const state = await readSavedState(page) as unknown as GameState;
  expect(enterWorldArea(state, 0, 0)).toBe(true);
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16; state.player.facing = facing;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
}

const arrivalStep = async (page: Page) => ((await readSavedState(page)) as unknown as GameState).ruinsArrival.step;

test('the first return to the ruins: Nell, three clues, and the survivor board', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = createInitialState(415);
  state.onboarding = createOpeningChapter(415, true);
  state.player.level = 8;
  state.claimedQuestRewardIds.push('level-5');
  state.restoration.fallenAtTick = 0;
  state.wildCreatures = []; state.raiders = [];
  await loadState(page, state);
  await travel(page, 66, 84, 'left');

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Talk to Nell');
  await page.screenshot({ path: testInfo.outputPath('nell-at-the-west-gate.png') });
  await action.click();
  const nell = page.getByRole('dialog', { name: 'Conversation with Nell' });
  await expect(nell).toContainText('I’m Nell');
  await nell.getByRole('button', { name: 'Go on' }).click();
  await expect(nell).toContainText('north gate');
  await nell.getByRole('button', { name: 'Go on' }).click();
  await page.screenshot({ path: testInfo.outputPath('nell-conversation.png') });
  await nell.getByRole('button', { name: 'I’ll go and look' }).click();
  await expect.poll(() => arrivalStep(page)).toBe(1);

  for (const [index, step] of RUINS_ARRIVAL_STEPS.entries()) {
    if (step.id === 'nell' || step.id === 'board') continue;
    await travel(page, step.target.tileX, step.target.tileY, 'up');
    await expect(action).toHaveText(step.action);
    await action.click();
    await expect.poll(() => arrivalStep(page)).toBe(index + 1);
  }

  await travel(page, 77, 88, 'up');
  await expect(action).toHaveText('Read the survivor board');
  await page.screenshot({ path: testInfo.outputPath('survivor-board.png') });
  await action.click();
  const board = page.getByRole('dialog', { name: 'Conversation with Survivor board' });
  await expect(board).toContainText('Pick who to find first');
  await page.screenshot({ path: testInfo.outputPath('survivor-board-choices.png') });
  await board.getByRole('button', { name: /Tavi at Kestrel/ }).click();
  await expect.poll(() => arrivalStep(page)).toBe(RUINS_ARRIVAL_DONE);
  expect(await page.evaluate(() => localStorage.getItem('elaris.pinnedQuest'))).toBe('tavi-restoration-find');

  // Nell has left once the walk is done, and the pin survives a reload.
  await reloadApp(page, 45_000);
  expect(await arrivalStep(page)).toBe(RUINS_ARRIVAL_DONE);
});
