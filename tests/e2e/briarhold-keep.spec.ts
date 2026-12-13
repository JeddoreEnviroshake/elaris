import { expect, test } from '@playwright/test';
import { TILE_SIZE } from '../../src/config/platform';
import { BRIARHOLD_KEEP as keep, dungeonBossId } from '../../src/content/dungeons';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { performDungeonInteraction } from '../../src/simulation/dungeons';
import { claimQuestReward, pendingQuestRewards, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { readSavedState, replaceSavedState } from './save';

test('Briarhold Keep shows its boss and treasure on its own map and pays the chest once', async ({ page, isMobile }, info) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(20_000);
  await openApp(page, '', 45_000);
  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(state.seed, true);
  expect(enterWorldArea(state, 1, 0)).toBe(true);
  reconcileQuestProgress(state);
  for (const quest of pendingQuestRewards(state)) claimQuestReward(state, quest.id);
  state.player.x = (keep.entrance.x + .5) * TILE_SIZE;
  state.player.y = (keep.entrance.y + 1.5) * TILE_SIZE;
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);

  const enter = page.getByRole('button', { name: 'Enter Vault' });
  await expect(enter).toBeVisible();
  if (isMobile) await enter.tap();
  else await page.keyboard.press('e');
  const miniMap = page.getByRole('button', { name: 'Open full-screen map' });
  await expect(miniMap.getByRole('img', { name: /Briarhold Keep minimap/ })).toBeVisible();
  await miniMap.click();
  await expect(page.getByRole('heading', { name: keep.name, exact: true })).toBeVisible();
  await expect(page.getByText(/Guards.*Treasure.*Boss/)).toBeVisible();
  await expect(page.getByText(/Eastern road/)).toBeHidden();
  await page.screenshot({ path: info.outputPath('briarhold-map.png') });
  await page.getByRole('button', { name: 'Close large map' }).click();
  await expect.poll(async () => (await readSavedState(page) as GameState | null)?.wildCreatures
    .some(creature => creature.id === dungeonBossId(keep.instance.key))).toBe(true);

  expect(performDungeonInteraction(state).ok).toBe(true);
  const boss = state.wildCreatures.find(creature => creature.id === dungeonBossId(keep.instance.key))!;
  state.wildCreatures = [boss];
  state.player.x = (42 + .5) * TILE_SIZE;
  state.player.y = (36 + .5) * TILE_SIZE;
  boss.bossSlam = { x: state.player.x, y: state.player.y, impactTick: state.tick + 600 };
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);
  await expect(miniMap.getByRole('img', { name: /Briarhold Keep minimap/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('ironback-slam.png') });

  // Start a cleared fixture to exercise the walk-up treasure action on each viewport.
  state.wildCreatures = [];
  state.player.x = (keep.treasure!.x + .5) * TILE_SIZE;
  state.player.y = (keep.treasure!.y + 1.5) * TILE_SIZE;
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);
  const chest = page.getByRole('button', { name: 'Open Chest' });
  await expect(chest).toBeVisible();
  if (isMobile) await chest.tap();
  else await page.keyboard.press('e');
  await expect(page.getByText(/Treasure Chest opened/).first()).toBeVisible();
  await expect.poll(async () => (await readSavedState(page) as GameState | null)?.containers[0]?.opened).toBe(true);
  await reloadApp(page, 45_000);
  await expect(chest).toBeHidden();
  await expect(miniMap.getByRole('img', { name: /Briarhold Keep minimap/ })).toBeVisible();
});
