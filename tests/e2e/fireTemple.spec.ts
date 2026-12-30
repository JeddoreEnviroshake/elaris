import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition, type CinderColossusState } from '../../src/content/temples';
import { unlockMagic } from '../../src/simulation/magicStatus';

/**
 * Elemental temples, build order step 6: the Fire Temple grey version in a real
 * browser. The full solve is covered by tests/unit/fireTemple.test.ts; this
 * checks the instance loads, draws its lava, crust and colossus, and that the
 * chamber guidance reaches the HUD. Screenshots land in tmp/fire-temple.
 */
const shot = (name: string) => `tmp/fire-temple/${name}`;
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

/** Inside the Fire Temple at the given tile, with `change` applied to the fresh instance. */
function insideFire(tileX: number, tileY: number, change: (state: GameState) => void = () => {}): GameState {
  const state = createInitialState(733);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.onboarding = createOpeningChapter(733, true);
  state.player.level = 14; state.player.maxMana = 40; state.player.mana = 40;
  unlockMagic(state, 'fireball');
  state.elementalTemples.temples.earth.rewardClaimed = true;
  state.elementalTemples.temples.fire.gateOpen = true;
  enterWorldArea(state, -3, -3);
  state.wildCreatures = []; state.raiders = [];
  const door = templeDefinition('fire').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY + 1.5) * 16;
  expect(enterTemple(state, 'fire').ok).toBe(true);
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16;
  change(state);
  return state;
}

test('the Fire Temple loads with its lava, crusts and the Ash Gate guidance', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, 'templeText=1', 45_000);

  await writeSnapshot(page, insideFire(80, 143));
  await expect(page.locator('body')).toContainText('The Ash Gate');
  await page.screenshot({ path: shot('vestibule.png') });

  // The Forge Hall's lava pit, from its south walkway.
  await writeSnapshot(page, insideFire(80, 114, state => { state.player.facing = 'up'; (state.templeInstance!.parts['ash-door'] as { open: boolean }).open = true; }));
  await expect(page.locator('body')).toContainText('The Forge Hall');
  await page.screenshot({ path: shot('forge-hall.png') });

  // A cooling crust down over the first channel.
  await writeSnapshot(page, insideFire(68, 81, state => {
    state.player.facing = 'up';
    const valve = state.templeInstance!.parts['c-valve-a'] as { lit: boolean; litUntilTick: number | null };
    valve.lit = true; valve.litUntilTick = state.tick + 60 * 60;
    (state.templeInstance!.parts['c-crust-a'] as { lowered: boolean }).lowered = true;
  }));
  await expect(page.locator('body')).toContainText('The Channels');
  await page.screenshot({ path: shot('crust.png') });

  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.templeInstance?.templeId).toBe('fire');
  expect(errors).toEqual([]);
});

test('the Cinder Colossus stands in its arena and glows when overheated', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, 'templeText=1', 45_000);
  await writeSnapshot(page, insideFire(89, 36, state => {
    state.player.facing = 'up';
    const boss = state.templeInstance!.boss as CinderColossusState;
    // Beside the player, clear of the HUD popups, for the screenshot.
    boss.x = (93 + .5) * 16; boss.y = (37 + .5) * 16;
    boss.slag = [{ x: (85 + .5) * 16, y: (38 + .5) * 16, impactAtTick: state.tick + 60 * 60 }];
    boss.awake = true; boss.phase = 'overheated'; boss.phaseUntilTick = state.tick + 60 * 60; boss.cracks = 1;
    boss.nextSlagTick = state.tick + 60 * 60;
    for (const id of ['a-brazier-w', 'a-brazier-n', 'a-brazier-e']) (state.templeInstance!.parts[id] as { lit: boolean }).lit = true;
  }));
  await expect(page.locator('body')).toContainText('The Cinder Colossus');
  await expect(page.locator('body')).toContainText('Core 1 / 3');
  await page.screenshot({ path: shot('colossus-overheated.png') });
  expect(errors).toEqual([]);
});
