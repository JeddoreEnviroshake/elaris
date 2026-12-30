import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition, type StormSovereignState } from '../../src/content/temples';
import { unlockMagic } from '../../src/simulation/magicStatus';

/**
 * Elemental temples, build order step 8: the Air Temple grey version in a real
 * browser. The full solve is covered by tests/unit/airTemple.test.ts; this
 * checks the instance loads, draws its storm rings, gust vents, wind walls and
 * the Storm Sovereign, and that the chamber guidance reaches the HUD.
 * Screenshots land in tmp/air-temple.
 */
const shot = (name: string) => `tmp/air-temple/${name}`;
test.beforeEach(async ({ page }) => { page.setDefaultTimeout(20_000); });

async function writeSnapshot(page: Page, state: GameState) {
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

/** Inside the Air Temple at the given tile, with `change` applied to the fresh instance. */
function insideAir(tileX: number, tileY: number, change: (state: GameState) => void = () => {}): GameState {
  const state = createInitialState(733);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.onboarding = createOpeningChapter(733, true);
  state.player.level = 22; state.player.maxMana = 60; state.player.mana = 60;
  unlockMagic(state, 'fireball'); unlockMagic(state, 'levitation'); unlockMagic(state, 'shield');
  for (const id of ['earth', 'fire', 'water'] as const)
    state.elementalTemples.temples[id] = { ...state.elementalTemples.temples[id], entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true };
  state.elementalTemples.temples.air.gateOpen = true;
  enterWorldArea(state, 3, -3);
  state.wildCreatures = []; state.raiders = [];
  const door = templeDefinition('air').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY + 1.5) * 16;
  // The storm at the door only lets a shielded traveller through.
  state.magicShieldUntilTick = state.tick + 300;
  expect(enterTemple(state, 'air').ok).toBe(true);
  state.magicShieldUntilTick = 0;
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16;
  change(state);
  return state;
}

test('the Air Temple loads with its storm rings, gust bridge and wind walls', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);

  await writeSnapshot(page, insideAir(80, 149, state => { state.player.facing = 'up'; }));
  await expect(page.locator('body')).toContainText('The Storm Gate');
  await page.screenshot({ path: shot('gate.png') });

  // The Storm Stair: rings flashing their warning up the narrow climb.
  await writeSnapshot(page, insideAir(80, 143, state => { state.player.facing = 'up'; }));
  await expect(page.locator('body')).toContainText('The Storm Stair');
  await page.screenshot({ path: shot('stair.png') });

  // The Gust Bridge: two lanes of wind over the chasm, blowing opposite ways.
  await writeSnapshot(page, insideAir(53, 106, state => { state.player.facing = 'left'; }));
  await expect(page.locator('body')).toContainText('The Gust Bridge');
  await page.screenshot({ path: shot('gust-bridge.png') });

  // The Hall of the Four, from the corridor up out of the spire.
  await writeSnapshot(page, insideAir(80, 80, state => { state.player.facing = 'up'; }));
  await expect(page.locator('body')).toContainText('The Hall of the Four');
  await page.screenshot({ path: shot('hall-of-four.png') });

  // The Crown Wind: two walls of wind and the headwind between them.
  await writeSnapshot(page, insideAir(93, 5, state => {
    state.player.facing = 'right';
    unlockMagic(state, 'gale');
    state.elementalTemples.temples.air.bossDefeated = true;
    state.templeInstance!.boss = null;
  }));
  await expect(page.locator('body')).toContainText('The Crown Wind');
  await page.screenshot({ path: shot('crown-wind.png') });

  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.templeInstance?.templeId).toBe('air');
  expect(errors).toEqual([]);
});

test('the Storm Sovereign holds its storm, then breaks the arena into islands', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);

  await writeSnapshot(page, insideAir(80, 40, state => {
    state.player.facing = 'up';
    const boss = state.templeInstance!.boss as StormSovereignState;
    boss.awake = true; boss.nextStrikeTick = state.tick + 60 * 60;
    boss.strikes = [{ x: (82 + .5) * 16, y: (36 + .5) * 16, impactAtTick: state.tick + 60 * 60 }];
  }));
  await expect(page.locator('body')).toContainText('Phase 1 / 3');
  await page.screenshot({ path: shot('sovereign-storm.png') });

  await writeSnapshot(page, insideAir(80, 33, state => {
    state.player.facing = 'up';
    const boss = state.templeInstance!.boss as StormSovereignState;
    boss.awake = true; boss.phase = 'islands'; boss.anchors = [true, false, false];
    boss.strikes = []; boss.nextStrikeTick = state.tick + 60 * 60;
  }));
  await expect(page.locator('body')).toContainText('1 / 3 storm anchors');
  await page.screenshot({ path: shot('sovereign-islands.png') });
  expect(errors).toEqual([]);
});
