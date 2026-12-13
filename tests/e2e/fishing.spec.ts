import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { openMenuTab } from './menu';
import { readSavedState, releaseSaveWriter } from './save';
import { TILE_SIZE, WORLD_TILES } from '../../src/config/platform';
import { createOpeningChapter } from '../../src/content/onboarding';
import { FISH_DEFINITIONS } from '../../src/content/fish';
import { terrainAtWithBuildings } from '../../src/simulation/landscape';
import { createInitialState, type GameState } from '../../src/simulation/state';

const world = (page: Page) => page.evaluate(() => {
  const state = (globalThis as any).__game.scene.getScene('world').state;
  return { session: state.fishing.session, journal: state.fishing.journal, castIndex: state.fishing.castIndex, coins: state.coins };
});

/** Elaris with the player on the bank, water one tile east, coins for a rod. */
function shorelineFixture(): GameState {
  const state = createInitialState(4242);
  state.onboarding = createOpeningChapter(state.seed, true);
  state.raiders = []; state.wildCreatures = [];
  state.gameBalance.defense.roamersPerArea = 0;
  state.respawnProtectionUntilTick = 1_000_000;
  state.coins = 60;
  const water = (x: number, y: number) => {
    const terrain = terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, x, y);
    return terrain === 'shallow-water' || terrain === 'deep-water';
  };
  for (let y = 4; y < WORLD_TILES - 4; y += 1) {
    for (let x = 4; x < WORLD_TILES - 4; x += 1) {
      if (terrainAtWithBuildings(state.seed, state.currentArea, state.buildings, x, y) === 'ground' && water(x + 1, y) && water(x + 2, y)) {
        state.player.x = x * TILE_SIZE + TILE_SIZE / 2; state.player.y = y * TILE_SIZE + TILE_SIZE / 2; state.player.facing = 'right';
        return state;
      }
    }
  }
  throw new Error('no Elaris shoreline');
}

test('buys a rod, casts, hooks, reels in a fish, logs it in the journal and keeps it after reload', async ({ page }, info) => {
  test.setTimeout(180_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await openApp(page, '', 45_000); await waitForDebugHandles(page);
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world'); Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null; scene.gridMovement.grounded = true; scene.onCriticalChanged();
  }, shorelineFixture());
  await page.waitForFunction(() => (globalThis as any).__renderer3d.areaKey === '0,0' && !(globalThis as any).__renderer3d.areaPreparing, undefined, { timeout: 45_000 });
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();

  // Tavi's offer row is the real purchase path; the shop overlay is driven elsewhere.
  await page.evaluate(async () => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const path = '/src/simulation/economy.ts';
    const economy = await import(/* @vite-ignore */ path);
    const result = economy.purchaseWillowRod(scene.state);
    if (!result.ok) throw new Error(result.message);
    scene.onCriticalChanged(); scene.refreshHudNow();
  });
  expect((await world(page)).coins).toBe(0);

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText(/Cast/);
  await action.click();
  await expect.poll(async () => (await world(page)).session?.stage).toBe('waiting');
  const panel = page.locator('[data-fishing-panel]');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-fishing-status]')).toContainText('Wait for a bite');
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.fishingLine.root.visible)).toBe(true);
  await page.screenshot({ path: info.outputPath('line-out.png') });

  await expect.poll(async () => (await world(page)).session?.stage, { timeout: 20_000, intervals: [50] }).toBe('bite');
  const button = page.locator('[data-fishing-button]');
  await expect(button).toHaveText('Hook!');
  await button.dispatchEvent('pointerdown', { pointerId: 1, button: 0 });
  await button.dispatchEvent('pointerup', { pointerId: 1, button: 0 });
  await expect.poll(async () => (await world(page)).session?.stage).toBe('fight');
  await expect(page.locator('[data-fishing-tension]')).toBeVisible();
  await page.screenshot({ path: info.outputPath('fight.png') });

  // Reel like a player: hold, ease off near the red, hold again.
  let holding = false;
  for (let i = 0; i < 1_200; i += 1) {
    const { session } = await world(page);
    if (!session) break;
    const want = session.tensionBps < 6_000;
    if (want !== holding) {
      await button.dispatchEvent(want ? 'pointerdown' : 'pointerup', { pointerId: 1, button: 0 });
      holding = want;
    }
    await page.waitForTimeout(30);
  }
  if (holding) await button.dispatchEvent('pointerup', { pointerId: 1, button: 0 });
  const after = await world(page);
  expect(after.session).toBeNull();
  expect(after.castIndex).toBe(1);
  const caught = Object.entries(after.journal) as Array<[keyof typeof FISH_DEFINITIONS, { caught: number; bestMm: number }]>;
  expect(caught).toHaveLength(1);
  const [fishId, entry] = caught[0]!;
  expect(entry.caught).toBe(1);
  await expect(panel).toBeHidden();
  await page.screenshot({ path: info.outputPath('landed.png') });

  await openMenuTab(page, 'Codex');
  await page.locator('[data-codex-filter="fish"]').click();
  await expect(page.locator(`[data-codex-entry="${fishId}"]`)).toContainText(FISH_DEFINITIONS[fishId].label);
  await expect(page.locator('[data-codex-unknown]').first()).toContainText('???');
  await page.screenshot({ path: info.outputPath('journal.png') });
  await page.keyboard.press('Escape');

  await releaseSaveWriter(page); await reloadApp(page, 45_000); await waitForDebugHandles(page);
  const saved = await readSavedState(page) as unknown as GameState;
  expect(saved.fishing.journal[fishId]).toEqual(entry);
  expect(saved.inventory[fishId]).toBe(1);
  expect(saved.tools.find(tool => tool.definitionId === 'willow-rod')?.durability).toBe(59);
  expect(errors).toEqual([]);
});
