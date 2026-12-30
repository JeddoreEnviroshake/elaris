import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { openGuide, workHere } from './story';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { CLOISTER_REST_PRICE } from '../../src/content/economy';
import { CHARTER_PLEDGE_TARGET, CHARTER_STONES_SITE, CIVIC_BUILDINGS, civicBuildingTotalLays } from '../../src/content/civicBuild';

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

/** Elaris rebuilt and Cinderpost's waystone raised: the district is open for building. */
function cinderpostOpen(): GameState {
  const state = createInitialState(415); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; state.restoration.fallenAtTick = 0;
  for (const building of CIVIC_BUILDINGS) {
    if (!building.district || building.id === 'cinderpost-waystone') state.civic.lays[building.id] = civicBuildingTotalLays(building);
  }
  Object.assign(state.inventory, { fiber: 60, stone: 60, wood: 60, cornerstone: 2 });
  state.coins = 2_000;
  enterWorldArea(state, -3, 0);
  state.wildCreatures = []; state.raiders = [];
  return state;
}

test('Cinderpost takes its first stage, then Dorran serves from the finished Forgeworks', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = cinderpostOpen();
  // South of the Forgeworks outline (footprint 87,70 7×6), facing it.
  state.player.x = 90.5 * 16; state.player.y = 77.4 * 16; state.player.facing = 'up';
  await loadState(page, state);

  const action = page.locator('[data-action-button]');
  // The walk-up offers the stage itself; the journal lays it too, and says the rest.
  await expect(action).toHaveText('Lay: Clear the slag heaps');
  await page.screenshot({ path: testInfo.outputPath('cinderpost-outlines.png') });
  await openGuide(page, 'Town');
  const forgeworks = page.locator('[data-civic-building="cinderpost-forgeworks"]');
  await expect(forgeworks).toContainText('0/4');
  await expect(page.locator('[data-civic-district-locked="ironwatch"]')).toContainText('Opens when Cinderpost is complete');
  await forgeworks.getByRole('button', { name: 'Lay: Clear the slag heaps' }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).civic.lays['cinderpost-forgeworks']).toBe(1);
  await page.keyboard.press('Escape');

  // The town finishes the Forgeworks; Dorran is at his counter.
  await releaseSaveWriter(page);
  const built = await readSavedState(page) as unknown as GameState;
  built.civic.lays['cinderpost-forgeworks'] = 4;
  built.player.x = Math.round((87 + 3.6) * 16); built.player.y = Math.round((70 + 3.3) * 16);
  await loadState(page, built);
  await expect(action).toHaveText('Talk to Dorran');
  await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Dorran' });
  await dialogue.getByRole('button', { name: /Show me your services|Show me what you have/ }).click();
  const overlay = page.locator('[data-ui-panel="npc-service-overlay"]');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('[data-offer-id="forgeworks-stock-iron-axe"]')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dorran-counter.png') });
  await overlay.locator('[data-offer-id="forgeworks-stock-iron-axe"]').getByRole('button', { name: 'Buy' }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).tools.some(tool => tool.definitionId === 'iron-axe')).toBe(true);
  expect(errors).toEqual([]);
});

/** Elaris, Cinderpost and Ironwatch rebuilt; Stillwater's waystone raised (SP6). */
function stillwaterOpen(): GameState {
  const state = createInitialState(416); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; state.restoration.fallenAtTick = 0;
  for (const building of CIVIC_BUILDINGS) {
    if (!building.district || building.district === 'cinderpost' || building.district === 'ironwatch' || building.id === 'stillwater-waystone') {
      state.civic.lays[building.id] = civicBuildingTotalLays(building);
    }
  }
  // The charter vote chose Stillwater first.
  state.civic.charterPledges.stillwater = CHARTER_PLEDGE_TARGET; state.civic.charterOrder = ['stillwater'];
  Object.assign(state.inventory, { fiber: 60, stone: 60, wood: 60, cornerstone: 2 });
  state.coins = 2_000;
  enterWorldArea(state, -1, 3);
  state.wildCreatures = []; state.raiders = [];
  return state;
}

test('Stillwater takes its first stage, then Ondine sells a Rest in the finished Cloister', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  const state = stillwaterOpen();
  // South of the Cloister outline (footprint 87,70 7×6), facing it.
  state.player.x = 90.5 * 16; state.player.y = 77.4 * 16; state.player.facing = 'up';
  await loadState(page, state);

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Lay: Clear the cloister walk');
  await page.screenshot({ path: testInfo.outputPath('stillwater-outlines.png') });
  await openGuide(page, 'Town');
  const cloister = page.locator('[data-civic-building="stillwater-cloister"]');
  await expect(cloister).toContainText('0/4');
  await expect(page.locator('[data-civic-district-locked="sylvaren"]')).toContainText('Opens when its charter is filled in the Elaris square');
  await expect(cloister.getByRole('button', { name: 'Lay: Clear the cloister walk' })).toBeEnabled();
  await page.keyboard.press('Escape');
  // Cinderpost laid from the journal; here one tap on the action button does it.
  await workHere(page, 'Lay: Clear the cloister walk');
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).civic.lays['stillwater-cloister']).toBe(1);
  expect((await readSavedState(page) as unknown as GameState).inventory.cornerstone).toBe(1);

  // The town finishes the Cloister; Ondine sits at the old chapel counter.
  await releaseSaveWriter(page);
  const built = await readSavedState(page) as unknown as GameState;
  built.civic.lays['stillwater-cloister'] = 4;
  built.player.x = Math.round((87 + 4) * 16); built.player.y = Math.round((70 + 3.75) * 16);
  Object.assign(built.player, { hp: 20, stamina: 10, mana: 0 });
  await loadState(page, built);
  await expect(action).toHaveText('Talk to Ondine');
  await action.click();
  const dialogue = page.getByRole('dialog', { name: 'Conversation with Ondine' });
  await dialogue.getByRole('button', { name: /Show me your services|Show me what you have/ }).click();
  const overlay = page.locator('[data-ui-panel="npc-service-overlay"]');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('[data-offer-id="cloister-rest"]')).toContainText('Restores health, stamina and mana to full');
  await page.screenshot({ path: testInfo.outputPath('ondine-counter.png') });
  await overlay.getByRole('button', { name: 'Rest in the cloister' }).click();
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).coins).toBe(built.coins - CLOISTER_REST_PRICE);
  const { hp, maxHp, mana, maxMana } = (await readSavedState(page) as unknown as GameState).player;
  expect({ hp, mana }).toEqual({ hp: maxHp, mana: maxMana });
  await expect(overlay).toContainText('Back to Stillwater Cloister');
  expect(errors).toEqual([]);
});

/** Elaris, Cinderpost and Ironwatch rebuilt: the charter stones stand in the square. */
function charterOpen(): GameState {
  const state = createInitialState(417); state.onboarding = createOpeningChapter(state.seed, true);
  state.player.level = 8; state.restoration.fallenAtTick = 0;
  for (const building of CIVIC_BUILDINGS) {
    if (!building.district || building.district === 'cinderpost' || building.district === 'ironwatch') state.civic.lays[building.id] = civicBuildingTotalLays(building);
  }
  state.civic.charterPledges.hollowmarch = 1;
  state.inventory.cornerstone = CHARTER_PLEDGE_TARGET;
  enterWorldArea(state, 0, 0);
  state.wildCreatures = []; state.raiders = [];
  // South of the ring, facing it.
  state.player.x = Math.round(CHARTER_STONES_SITE.x * 16); state.player.y = Math.round((CHARTER_STONES_SITE.y + 2.4) * 16); state.player.facing = 'up';
  return state;
}

test('the charter stones in the Elaris square choose Verdant Reach to open next', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);
  await loadState(page, charterOpen());

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Rebuild Elaris');
  await page.screenshot({ path: testInfo.outputPath('charter-stones.png') });
  await action.click();
  const vote = page.locator('[data-charter-vote]');
  await expect(vote).toBeVisible();
  await expect(vote.locator('[data-charter="hollowmarch"]')).toContainText(`1/${CHARTER_PLEDGE_TARGET} pledged`);
  await page.screenshot({ path: testInfo.outputPath('charter-vote.png') });
  const pledge = page.getByRole('button', { name: 'Pledge 1 Elarium to Verdant Reach' });
  for (let count = 1; count <= CHARTER_PLEDGE_TARGET; count++) {
    await pledge.click();
    await expect.poll(async () => (await readSavedState(page) as unknown as GameState).civic.charterPledges.verdant).toBe(count);
  }
  await expect.poll(async () => (await readSavedState(page) as unknown as GameState).civic.charterOrder).toEqual(['verdant']);
  await expect(vote.locator('[data-charter="verdant"]')).toHaveCount(0);
  // Hollowmarch keeps its pledge; Verdant Reach is listed open with its waystone first.
  await expect(vote.locator('[data-charter="hollowmarch"]')).toContainText(`1/${CHARTER_PLEDGE_TARGET} pledged`);
  await expect(page.locator('[data-civic-building="verdant-waystone"]')).toBeVisible();
  await expect(page.locator('[data-civic-district-locked="stillwater"]')).toContainText('Opens when its charter is filled in the Elaris square');
  expect(errors).toEqual([]);
});
