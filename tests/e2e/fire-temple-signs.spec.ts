import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition, type CinderColossusState } from '../../src/content/temples';
import { reconcileQuestProgress } from '../../src/simulation/progression';
import { unlockMagic } from '../../src/simulation/magicStatus';

/**
 * temple-signs-plan.md Phase 4: the Fire Temple shows no goal panel. The route
 * beacon and the cues in fireCues.ts carry it. Fixtures only skip walking.
 */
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

type Parts = Record<string, Record<string, unknown>>;
const set = (state: GameState, changes: Parts) => {
  for (const [id, change] of Object.entries(changes)) Object.assign(state.templeInstance!.parts[id]!, change);
};
const HALL: Parts = { 'ash-seal': { broken: true }, 'ash-door': { open: true } };

/** One view: load the fixture, look along `yaw` (0 north, 90 west, -90 east), check the panel is gone, take a picture. */
async function view(page: Page, info: TestInfo, name: string, x: number, y: number, yaw: number, pitch: number, change: (state: GameState) => void) {
  await writeSnapshot(page, insideFire(x, y, state => { reconcileQuestProgress(state); state.wildCreatures = []; change(state); }));
  await expect(page.getByText('Travelling to')).toHaveCount(0, { timeout: 30_000 });
  await page.evaluate(([yaw, pitch]) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.firstPersonLookPrimed = true;
    const view = scene.firstPersonHud.view;
    view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch;
  }, [yaw, pitch]);
  await page.waitForTimeout(800);
  await expect(page.locator('[data-temple-objective]')).toBeHidden();
  await page.screenshot({ path: info.outputPath(`${name}.png`) });
}
const beam = (page: Page) => page.evaluate(() => {
  const beam = (globalThis as any).__renderer3d.questBeam;
  return { shown: beam.shown, x: beam.root.position.x, z: beam.root.position.z };
});

test.beforeEach(async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, '', 45_000);
});

test('seals show the heat they need', async ({ page }, info) => {
  await view(page, info, 'ash-seal', 81, 143, -55, -5, state => { state.player.mana = 18; });
  // 18 MP cannot break it: the beacon stands on the well first.
  expect(await beam(page)).toMatchObject({ shown: true, x: 84.5, z: 143.5 });
  await view(page, info, 'window-seal', 112, 104, -90, -5, state => {
    set(state, { ...HALL, 'm-seal-1': { lastDamage: 40 } }); state.player.mana = 23;
  });
});

test('the mural is numbered and the forge door counts furnaces', async ({ page }, info) => {
  await view(page, info, 'mural', 52, 96, 60, 6, state => set(state, { ...HALL, 'b-slit-door': { open: true }, 'b-ember': { lit: true } }));
  await view(page, info, 'forge-door', 80, 99, 0, 0, state => set(state, { ...HALL, 'b-furnace': { lit: true } }));
});

test('valves, the lane and the plate show what they want', async ({ page }, info) => {
  await view(page, info, 'valve', 69, 80, 5, -8, state => set(state, HALL));
  await view(page, info, 'plate', 65, 53, 8, -8, state => set(state, HALL));
});

test('the Colossus shows its braziers and the heat its core needs', async ({ page }, info) => {
  await view(page, info, 'colossus', 89, 37, 0, 8, state => {
    const boss = state.templeInstance!.boss as CinderColossusState;
    Object.assign(boss, { awake: true, x: 89.5 * 16, y: 33.5 * 16, nextSlagTick: state.tick + 9999,
      // Overheated, so it stands still at casting range with the shell open.
      phase: 'overheated', phaseUntilTick: state.tick + 9999 });
    set(state, { ...HALL, 'a-brazier-w': { lit: true }, 'a-brazier-n': { lit: true }, 'a-brazier-e': { lit: true } });
  });
});
