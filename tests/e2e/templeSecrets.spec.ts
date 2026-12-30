import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition } from '../../src/content/temples';
import { unlockMagic } from '../../src/simulation/magicStatus';

/**
 * Elemental temples step 8b: the backtrack secrets in a real browser. The rules
 * are covered by tests/unit/templeSecrets.test.ts; this checks each room draws
 * (the Earth lava moat, the Fire slag gallery, the Water wind walls and the
 * relic plinths) and that its chamber name reaches the HUD. Screenshots land in
 * tmp/temple-secrets.
 */
const shot = (name: string) => `tmp/temple-secrets/${name}`;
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

function inside(id: 'earth' | 'fire' | 'water', tileX: number, tileY: number, facing: GameState['player']['facing']): GameState {
  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(733, true);
  state.player.level = 24; state.player.maxMana = 70; state.player.mana = 70;
  for (const spell of ['fireball', 'levitation', 'shield', 'gale'] as const) unlockMagic(state, spell);
  for (const temple of ['earth', 'fire', 'water', 'air'] as const)
    state.elementalTemples.temples[temple] = { ...state.elementalTemples.temples[temple], entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true };
  const temple = templeDefinition(id);
  const [areaX, areaY] = temple.areaKey.split(',').map(Number);
  enterWorldArea(state, areaX!, areaY!);
  state.wildCreatures = []; state.raiders = [];
  state.player.x = (temple.door.tileX + .5) * 16; state.player.y = (temple.door.tileY + 1.5) * 16;
  expect(enterTemple(state, id).ok).toBe(true);
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16; state.player.facing = facing;
  return state;
}

test('each earlier temple draws its secret room and relic', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await openApp(page, 'templeText=1', 45_000);

  await writeSnapshot(page, inside('earth', 88, 81, 'up'));
  await expect(page.locator('body')).toContainText('The Lava Vault');
  await page.screenshot({ path: shot('earth-lava-vault.png') });

  await writeSnapshot(page, inside('fire', 89, 123, 'right'));
  await expect(page.locator('body')).toContainText('The Slag Gallery');
  await page.screenshot({ path: shot('fire-slag-gallery.png') });

  await writeSnapshot(page, inside('water', 96, 115, 'right'));
  await expect(page.locator('body')).toContainText('The Choir Loft');
  await page.screenshot({ path: shot('water-choir-loft.png') });

  await writeSnapshot(page, inside('water', 107, 115, 'right'));
  await page.screenshot({ path: shot('water-relic.png') });
  expect(errors).toEqual([]);
});
