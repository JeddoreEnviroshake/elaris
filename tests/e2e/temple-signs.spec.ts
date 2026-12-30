import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { reconcileQuestProgress } from '../../src/simulation/progression';
import { enterWorldArea } from '../../src/simulation/areas';
import { templeDefinition } from '../../src/content/temples';

/**
 * temple-signs-plan.md Phase 1: inside the Earth Temple no goal panel shows;
 * the action button reads a sign onto a card, "Read closer" reveals the next
 * hint, and walking away closes it. Fixtures only skip walking.
 */
test.beforeEach(async ({ page }) => { page.setDefaultTimeout(20_000); });

async function writeSnapshot(page: Page, state: GameState) {
  await releaseSaveWriter(page);
  await page.evaluate(async ({ state }) => {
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
  }, { state });
  await reloadApp(page, 45_000);
}
async function place(page: Page, tileX: number, tileY: number, change: (state: GameState) => void = () => {}) {
  await releaseSaveWriter(page);
  const state = await readSavedState(page) as unknown as GameState;
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16;
  change(state);
  await writeSnapshot(page, state);
}
function atEarthDoor(): GameState {
  const state = createInitialState(731);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.onboarding = createOpeningChapter(731, true);
  state.player.level = 10;
  enterWorldArea(state, 3, 3);
  const door = templeDefinition('earth').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY - .5) * 16;
  // Level 10 is past the fall: settle it here so its story dialog doesn't open over the action button.
  reconcileQuestProgress(state);
  state.wildCreatures = []; state.raiders = [];
  return state;
}

test('one Earth Temple sign replaces the goal panel', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openApp(page, '', 45_000);
  await writeSnapshot(page, atEarthDoor());
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Enter the Earth Temple');
  await action.click();
  await expect.poll(async () => ((await readSavedState(page)) as unknown as GameState).currentArea?.key).toBe('64,64');
  await expect(page.getByText('Travelling to')).toHaveCount(0, { timeout: 30_000 });

  // No words on screen in the court.
  await expect(page.locator('[data-temple-objective]')).toBeHidden();
  const card = page.locator('[data-temple-sign]');
  await expect(card).toBeHidden();

  // Walk up to the Warden's sign (78, 54) from the lift side, the way it faces.
  await place(page, 78, 55);
  await expect(action).toHaveText('Read sign');
  await page.screenshot({ path: testInfo.outputPath('warden-sign-unread.png') });
  await action.click();
  await expect(card).toBeVisible();
  await expect(card).toContainText('The Lower Landing');
  await expect(card).toContainText('let it charge through');
  await expect(card).not.toContainText('glowing stump');
  await page.screenshot({ path: testInfo.outputPath('warden-sign-card.png') });

  await card.getByRole('button', { name: 'Read closer' }).click();
  await expect(card).toContainText('Cast Fireball at the stump');
  await card.getByRole('button', { name: 'Read closer' }).click();
  await expect(card).toContainText('shoot its open core');
  await expect(card.getByRole('button', { name: 'Read closer' })).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath('warden-sign-all-hints.png') });

  // G closes the card, and the sign can be opened again.
  await expect(card.getByRole('button', { name: 'Close', exact: true })).toHaveAttribute('data-key-hint', 'G');
  await page.keyboard.press('g');
  await expect(card).toBeHidden();
  await action.click();
  await expect(card).toBeVisible();

  // Walking away closes the card.
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(2_000); await page.keyboard.up('ArrowDown');
  await expect(card).toBeHidden();
  expect(errors).toEqual([]);
});

test('the Warden sign reads from first person', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, '', 45_000);
  await writeSnapshot(page, atEarthDoor());
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Enter the Earth Temple');
  await action.click();
  await expect.poll(async () => ((await readSavedState(page)) as unknown as GameState).currentArea?.key).toBe('64,64');
  await expect(page.getByText('Travelling to')).toHaveCount(0, { timeout: 30_000 });
  // Lift side of the landing, looking north at the sign.
  const lookNorth = () => page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.firstPersonLookPrimed = true;
    const view = scene.firstPersonHud.view;
    view.look.yawDegrees = 0; view.look.pitchDegrees = -8;
  });
  await place(page, 80, 59);
  await lookNorth(); await page.waitForTimeout(800);
  await page.screenshot({ path: testInfo.outputPath('warden-sign-first-person-far.png') });
  await place(page, 78, 56);
  await lookNorth(); await page.waitForTimeout(800);
  await expect(action).toHaveText('Read sign');
  await page.screenshot({ path: testInfo.outputPath('warden-sign-first-person.png') });
});

test('the route beacon and floor channel show the way in first person', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, '', 45_000);
  await writeSnapshot(page, atEarthDoor());
  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Enter the Earth Temple');
  await action.click();
  await expect.poll(async () => ((await readSavedState(page)) as unknown as GameState).currentArea?.key).toBe('64,64');
  await expect(page.getByText('Travelling to')).toHaveCount(0, { timeout: 30_000 });
  const look = (yaw: number, pitch = -6) => page.evaluate(([yaw, pitch]) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.firstPersonLookPrimed = true;
    const view = scene.firstPersonHud.view;
    view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch;
  }, [yaw, pitch]);
  const beam = () => page.evaluate(() => {
    const beam = (globalThis as any).__renderer3d.questBeam;
    return { shown: beam.shown, x: beam.root.position.x, z: beam.root.position.z };
  });
  // Fresh temple: the beacon stands on the bridge treadle, west across the Miners' Road.
  await place(page, 72, 92);
  await look(90); await page.waitForTimeout(800);
  await expect.poll(beam).toEqual({ shown: true, x: 55.5, z: 91.5 });
  await page.screenshot({ path: testInfo.outputPath('route-beacon-treadle.png') });
  // Up close it steps aside; the dim channel runs from the treadle to the raised bridge.
  await place(page, 57, 90);
  await look(90, -30); await page.waitForTimeout(800);
  await expect.poll(async () => (await beam()).shown).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('treadle-channel.png') });
});
