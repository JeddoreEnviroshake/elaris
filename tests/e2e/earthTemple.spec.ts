import { NpcDialogueController } from '../../src/presentation/npcDialogue';
import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { readSavedState, releaseSaveWriter } from './save';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { MAGIC_FADE_NOTICE } from '../../src/simulation/temples';
import { templeDefinition } from '../../src/content/temples';
import { acquireWildCreature } from '../../src/simulation/creatureAcquisition';
import { setCreatureRole } from '../../src/simulation/gameplayCommands';
import { newWildCreature } from '../../src/simulation/worldGeneration';

/**
 * Elemental temples, build order step 4: the Earth Temple grey version in a
 * real browser. Fixtures only skip walking between rooms; every puzzle event
 * uses the game's own controls (action button, arrow keys, magic button, rune
 * keys). The full solve order is covered by tests/unit/temples.test.ts.
 */
test.beforeEach(async ({ page }) => { page.setDefaultTimeout(20_000); });

async function writeSnapshot(page: Page, state: GameState, saveVersion?: number) {
  await releaseSaveWriter(page);
  await page.evaluate(async ({ state, saveVersion }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('snapshots', 'readwrite'); const store = tx.objectStore('snapshots');
      const request = store.get('current');
      request.onsuccess = () => store.put({ ...request.result, ...(saveVersion ? { meta: { ...request.result.meta, saveVersion } } : {}), state }, 'current');
      tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
    });
  }, { state, saveVersion });
  await reloadApp(page, 45_000);
}
async function saved(page: Page): Promise<GameState> {
  return await readSavedState(page) as unknown as GameState;
}
/** Re-seed the current save with the player moved (and anything else changed). */
async function place(page: Page, tileX: number, tileY: number, change: (state: GameState) => void = () => {}) {
  await releaseSaveWriter(page);
  const state = await saved(page);
  state.player.x = (tileX + .5) * 16; state.player.y = (tileY + .5) * 16;
  change(state);
  await writeSnapshot(page, state);
}
function adventurer(): GameState {
  const state = createInitialState(731);
  new NpcDialogueController().start(state, 'lyra-apprentice');
  state.onboarding = createOpeningChapter(731, true);
  state.player.level = 10;
  const tool = (id: string, definitionId: string) => ({ instanceId: id, definitionId, durability: 200, maxDurability: 240, powerRank: 0, speedRank: 0, durabilityRank: 0 }) as GameState['tools'][number];
  state.tools = [tool('bow', 'bow'), tool('pick', 'iron-pick'), tool('axe', 'iron-axe'), tool('sickle', 'iron-sickle')];
  state.inventory.arrow = 20; state.inventory['cloth-mask'] = 6;
  enterWorldArea(state, 3, 3);
  const door=templeDefinition('earth').door;
  state.player.x = (door.tileX+.5)*16; state.player.y = (door.tileY-.5)*16;
  state.wildCreatures = []; state.raiders = [];
  return state;
}
/** Hold a direction briefly: one short step that also turns the aim that way. */
async function aim(page: Page, key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown') {
  await page.keyboard.down(key); await page.waitForTimeout(140); await page.keyboard.up(key); await page.waitForTimeout(250);
}
async function part<T>(page: Page, id: string): Promise<T> {
  return (await saved(page)).templeInstance?.parts[id] as T;
}
/** Flush the running game's save (derived states change a tick after a hit), then read it. */
async function flushed(page: Page): Promise<GameState> {
  await releaseSaveWriter(page);
  return saved(page);
}

test('the Earth Temple grey version plays through with real controls', async ({ page }, testInfo) => {
  test.setTimeout(900_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  await writeSnapshot(page, adventurer());
  const action = page.locator('[data-action-button]');
  const magic = page.locator('[data-magic-attack]');

  // The door: the action button enters the instance.
  await expect(action).toHaveText('Enter the Earth Temple');
  await action.click();
  await expect.poll(async () => (await saved(page)).currentArea?.key).toBe('64,64');
  await expect(page.getByText('Travelling to')).toHaveCount(0, { timeout: 30_000 });
  await page.screenshot({ path: testInfo.outputPath('earth-vestibule.png') });

  // Far Sight: an arrow at the far sigil lowers the bridge.
  await place(page, 55, 91, state => { state.equippedToolId = 'bow'; });
  await aim(page, 'ArrowLeft');
  await action.click();
  await expect.poll(async () => (await part<{ lit: boolean }>(page, 'fs-far-sigil'))?.lit).toBe(true);
  await page.waitForTimeout(500);
  expect((await flushed(page)).templeInstance!.parts['fs-bridge']).toMatchObject({ lowered: true });
  await reloadApp(page, 45_000);
  await page.screenshot({ path: testInfo.outputPath('earth-far-sight-bridge.png') });

  // Held Breath: Lightning from the magic button lights the brazier.
  await place(page, 128, 92, state => { state.equippedToolId = null; state.player.mana = state.player.maxMana; });
  await aim(page, 'ArrowRight');
  await magic.click();
  await expect.poll(async () => (await part<{ lit: boolean }>(page, 'hb-brazier'))?.lit).toBe(true);

  // Roots: the action button swings the pick at the cracked wall.
  await place(page, 51, 50, state => {
    state.equippedToolId = 'pick';
    state.templeInstance!.parts['r-root'] = { kind: 'root-barrier', hitsLeft: 0, cut: true };
  });
  await expect(action).toHaveText('Break the cracked wall');
  for (let swing = 0; swing < 3; swing++) { await action.click(); await page.waitForTimeout(400); }
  await expect.poll(async () => (await part<{ broken: boolean }>(page, 'r-crack'))?.broken).toBe(true);

  // The Stone Warden, stuck in the north wall with one seam left: one arrow finishes it.
  await place(page, 80, 33, state => {
    state.equippedToolId = 'bow';
    state.inventory['cloth-mask'] = 6;
    state.templeInstance!.boss = { ...state.templeInstance!.boss!, x: 80.5 * 16, y: 28 * 16, phase: 'stunned', phaseUntilTick: state.tick + 60 * 60,
      dirX: 0, dirY: -1000, seamsBroken: 2, seamHitThisStun: false, awake: true, nextSlamTick: state.tick + 60 * 60, slamAtTick: null, fogUntilTick: null };
  });
  await page.screenshot({ path: testInfo.outputPath('earth-stone-warden.png') });
  await aim(page, 'ArrowUp');
  await action.click();
  await expect.poll(async () => (await saved(page)).elementalTemples?.temples.earth.bossDefeated).toBe(true);

  // The Molten Heart: take Fireball.
  await place(page, 80, 17, state => { state.equippedToolId = null; });
  await expect(action).toHaveText('Take Fireball');
  await action.click();
  await expect.poll(async () => (await saved(page)).unlockedMagic).toContain('fireball');

  // Key 7 now means Fireball (locked runes are skipped); burn the thick bramble on the shortcut.
  await place(page, 49, 18, state => { state.player.mana = state.player.maxMana; });
  await expect(page.locator('[data-magic-rune="fireball"]')).toHaveAttribute('data-locked', 'false');
  await expect(page.locator('[data-magic-rune="shield"]')).toHaveAttribute('data-locked', 'true');
  await page.keyboard.press('7');
  await expect(page.locator('[data-magic-rune="fireball"]')).toHaveAttribute('aria-pressed', 'true');
  await aim(page, 'ArrowDown');
  await magic.click();
  await expect.poll(async () => (await part<{ phase: string }>(page, 'r-thick-2'))?.phase).not.toBe('intact');
  await page.waitForTimeout(3000);
  await expect.poll(async () => {
    const state = await flushed(page);
    return ['r-thick-1', 'r-thick-2', 'r-thick-3', 'r-thick-4', 'r-thick-5', 'r-thick-6']
      .every(id => (state.templeInstance?.parts[id] as { phase: string } | undefined)?.phase === 'gone');
  }, { timeout: 20_000 }).toBe(true);
  await reloadApp(page, 45_000);
  await page.screenshot({ path: testInfo.outputPath('earth-bramble-burned.png') });

  // The shortcut opens from the hub side, and the exit returns to the door outside.
  await place(page, 87, 98);
  await expect(action).toHaveText('Shortcut to the entrance');
  await action.click();
  await expect.poll(async () => (await part<{ open: boolean }>(page, 'entry-shortcut'))?.open).toBe(true);
  await place(page, 80, 145);
  await expect(action).toHaveText('Leave the Earth Temple');
  await action.click();
  await expect.poll(async () => (await saved(page)).currentArea?.key).toBe('3,3');
  expect((await saved(page)).templeInstance).toBeNull();
  expect(errors).toEqual([]);
});

test('an old save loses its extra spells once, with the fade notice shown exactly once', async ({ page }) => {
  test.setTimeout(300_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const old = createInitialState(733) as unknown as Record<string, unknown> & GameState;
  old.onboarding = createOpeningChapter(733, true);
  old.selectedMagic = 'fireball';
  for (const field of ['unlockedMagic', 'elementalTemples', 'templeInstance']) delete old[field];
  await writeSnapshot(page, old, 104);
  await expect(page.getByText(MAGIC_FADE_NOTICE)).toBeVisible();
  const migrated = await saved(page);
  expect(migrated.unlockedMagic).toEqual([]);
  expect(migrated.selectedMagic).toBe('lightning');
  await expect(page.locator('[data-magic-rune="fireball"]')).toHaveAttribute('data-locked', 'true');
  await expect.poll(async () => (await saved(page)).elementalTemples?.fadeNoticePending).toBe(false);
  await releaseSaveWriter(page);
  await reloadApp(page, 45_000);
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText(MAGIC_FADE_NOTICE)).toHaveCount(0);
});

test('timed sigils show their countdown and open the Door of Three Eyes; a companion holds a plate', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, '', 45_000);
  const state = adventurer();
  const wild = newWildCreature('wild-pip', 'tuftle', state.player.x, state.player.y);
  state.wildCreatures.push(wild);
  const pip = acquireWildCreature(state, wild)!; pip.name = 'Pip';
  setCreatureRole(state, pip.id, 'follow'); state.battleCompanionId = null;
  state.wildCreatures = [];
  await writeSnapshot(page, state);
  const action = page.locator('[data-action-button]');
  await action.click();
  await expect.poll(async () => (await saved(page)).currentArea?.key).toBe('64,64');
  const goal = page.locator('[data-temple-objective]');
  await expect(goal).toContainText('The Entry Hall');
  await expect(goal).toContainText('masks');

  // Three Eyes: the goal banner explains the room; each hit counts and counts down.
  await place(page, 36, 91, s => { s.equippedToolId = 'bow'; });
  await expect(goal).toContainText('Three Eyes');
  await expect(goal).toContainText('0 / 3 sigils lit');
  await aim(page, 'ArrowLeft'); await action.click();
  await expect(goal).toContainText(/1 \/ 3 sigils lit · first fades in \d s/);
  await page.screenshot({ path: testInfo.outputPath('three-eyes-one-lit.png') });
  await aim(page, 'ArrowUp'); await action.click();
  await aim(page, 'ArrowDown'); await action.click();
  await expect(page.getByText(/Door of Three Eyes opens/)).toBeVisible();
  await expect(goal).toContainText('Solved');
  await page.screenshot({ path: testInfo.outputPath('three-eyes-door-open.png') });

  // The Counterweight: send Pip to the plate from beside it; the plate holds and the door stays open.
  await place(page, 38, 80, s => { s.equippedToolId = null; });
  await expect(action).toHaveText('Send Pip to hold the plate');
  await action.click();
  // The plate's outcome replaces the "Pip stays" line in the same frame, so check what the player sees.
  await expect(page.getByText(/Counterweight plate sinks: your companion holds it down/)).toBeVisible();
  await expect(action).toHaveText('Call Pip back');
  await expect(goal).toContainText('Pip is holding the counterweight plate');
  for (let step = 0; step < 4; step++) await aim(page, 'ArrowLeft');
  await page.waitForTimeout(1500);
  const held = await flushed(page);
  expect(held.templeInstance!.parts['fs-weight-plate']).toMatchObject({ pressedBy: 'companion' });
  expect(held.templeInstance!.parts['fs-brazier-door']).toMatchObject({ open: true });
  await reloadApp(page, 45_000);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: testInfo.outputPath('pip-holds-the-plate.png') });
  expect(errors).toEqual([]);
});
