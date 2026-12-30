import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition, type TideSerpentState } from '../../src/content/temples';
import { unlockMagic } from '../../src/simulation/magicStatus';

/**
 * Elemental temples, build order step 7: the Water Temple grey version in a real
 * browser. The full solve is covered by tests/unit/waterTemple.test.ts; this
 * checks the instance loads, draws its water floors, currents and the serpent,
 * and that the chamber guidance reaches the HUD. Screenshots land in tmp/water-temple.
 */
const shot = (name: string) => `tmp/water-temple/${name}`;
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

type Valve = { level: 'high' | 'mid' | 'low'; resetAtTick: number | null };

/** Inside the Water Temple at the given tile, with `change` applied to the fresh instance. */
function insideWater(tileX: number, tileY: number, change: (state: GameState) => void = () => {}): GameState {
  const state = createInitialState(733);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.onboarding = createOpeningChapter(733, true);
  state.player.level = 18; state.player.maxMana = 50; state.player.mana = 50;
  unlockMagic(state, 'fireball'); unlockMagic(state, 'levitation');
  for (const id of ['earth', 'fire'] as const)
    state.elementalTemples.temples[id] = { ...state.elementalTemples.temples[id], entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true };
  state.elementalTemples.temples.water.gateOpen = true;
  enterWorldArea(state, -3, 3);
  state.wildCreatures = []; state.raiders = [];
  const door = templeDefinition('water').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY + 1.5) * 16;
  expect(enterTemple(state, 'water').ok).toBe(true);
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16;
  change(state);
  return state;
}

test('the Water Temple loads with its flooded floors, cisterns and currents', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);

  await writeSnapshot(page, insideWater(80, 149, state => { state.player.facing = 'up'; }));
  await expect(page.locator('body')).toContainText('The Flooded Porch');
  await page.screenshot({ path: shot('porch.png') });

  // The Narthex: its valve at high floods the west passage solid and floats the gate.
  await writeSnapshot(page, insideWater(84, 138, state => {
    state.player.facing = 'left';
    (state.templeInstance!.parts['n-valve'] as Valve).level = 'high';
  }));
  await expect(page.locator('body')).toContainText('The Narthex');
  await page.screenshot({ path: shot('narthex-high.png') });

  // The three cisterns, from the lane, mid-puzzle (two of three right).
  await writeSnapshot(page, insideWater(47, 108, state => {
    state.player.facing = 'left';
    const parts = state.templeInstance!.parts;
    (parts['tA'] as Valve).level = 'mid'; (parts['tB'] as Valve).level = 'high'; (parts['tC'] as Valve).level = 'mid';
  }));
  await expect(page.locator('body')).toContainText('Three Cisterns');
  await page.screenshot({ path: shot('cisterns.png') });

  // The Long Reach: two current lanes running opposite ways.
  await writeSnapshot(page, insideWater(127, 104, state => { state.player.facing = 'up'; }));
  await expect(page.locator('body')).toContainText('The Long Reach');
  await page.screenshot({ path: shot('long-reach.png') });

  // The Drowned Braziers: pool flooded, braziers doused.
  await writeSnapshot(page, insideWater(67, 80, state => {
    state.player.facing = 'up';
    (state.templeInstance!.parts['e-valve'] as Valve).level = 'high';
  }));
  await expect(page.locator('body')).toContainText('The Drowned Braziers');
  await page.screenshot({ path: shot('drowned-braziers.png') });

  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.templeInstance?.templeId).toBe('water');
  expect(errors).toEqual([]);
});

test('the Tide Serpent swims its basin, then lies stranded when the sluice drains it', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, '', 45_000);

  await writeSnapshot(page, insideWater(90, 46, state => {
    state.player.facing = 'up';
    const boss = state.templeInstance!.boss as TideSerpentState;
    boss.awake = true; boss.nextJetTick = state.tick + 60 * 60;
    boss.jets = [{ x: (91 + .5) * 16, y: (44 + .5) * 16, impactAtTick: state.tick + 60 * 60 }];
  }));
  await expect(page.locator('body')).toContainText('The Tide Serpent');
  await page.screenshot({ path: shot('serpent-submerged.png') });

  await writeSnapshot(page, insideWater(96, 43, state => {
    state.player.facing = 'up';
    (state.templeInstance!.parts['a-sluice'] as Valve).level = 'low';
    (state.templeInstance!.parts['a-sluice'] as Valve).resetAtTick = state.tick + 60 * 60;
    const boss = state.templeInstance!.boss as TideSerpentState;
    boss.awake = true; boss.phase = 'stranded'; boss.wounds = 1; boss.gillOpen = true;
    // Just ahead of the player, below the HUD popups, for the screenshot.
    boss.x = (97 + .5) * 16; boss.y = (47 + .5) * 16; boss.jets = [];
    boss.nextJetTick = state.tick + 60 * 60; boss.nextThrashTick = state.tick + 60 * 60; boss.thrashAtTick = null;
  }));
  await expect(page.locator('body')).toContainText('Wounds 1 / 3');
  await expect(page.locator('body')).toContainText('gill open');
  await page.screenshot({ path: shot('serpent-stranded.png') });
  expect(errors).toEqual([]);
});
