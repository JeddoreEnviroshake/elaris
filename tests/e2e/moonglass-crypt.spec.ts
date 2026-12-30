import { expect, test } from '@playwright/test';
import { TILE_SIZE } from '../../src/config/platform';
import { MOONGLASS_CRYPT as crypt, dungeonBossId } from '../../src/content/dungeons';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { performDungeonInteraction } from '../../src/simulation/dungeons';
import { claimQuestReward, pendingQuestRewards, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { replaceSavedState } from './save';

test('Moonglass Crypt switches both maps and presents the Glassback’s cross-shaped warning', async ({ page, isMobile }, info) => {
  test.setTimeout(100_000);
  page.setDefaultTimeout(20_000);
  await openApp(page, '', 45_000);

  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(state.seed, true);
  expect(enterWorldArea(state, 2, 0)).toBe(true);
  reconcileQuestProgress(state);
  for (const quest of pendingQuestRewards(state)) claimQuestReward(state, quest.id);
  state.player.x = (crypt.entrance.x + .5) * TILE_SIZE;
  state.player.y = (crypt.entrance.y + 1.5) * TILE_SIZE;
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);

  const enter = page.getByRole('button', { name: 'Enter Crypt' });
  await expect(enter).toBeVisible();
  if (isMobile) await enter.tap();
  else await page.keyboard.press('e');
  const miniMap = page.getByRole('button', { name: 'Open full-screen map' });
  await expect(miniMap.getByRole('img', { name: /Moonglass Crypt minimap/ })).toBeVisible();
  await miniMap.click();
  await expect(page.getByRole('heading', { name: crypt.name, exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /Moonglass Crypt map.*boss.*treasure/ })).toBeVisible();
  await expect(page.getByText(/Eastern road/)).toBeHidden();
  await page.screenshot({ path: info.outputPath('crypt-map.png') });
  await page.getByRole('button', { name: 'Close large map' }).click();

  expect(performDungeonInteraction(state).ok).toBe(true);
  const boss = state.wildCreatures.find(creature => creature.id === dungeonBossId(crypt.instance.key))!;
  state.wildCreatures = [boss];
  state.player.x = (43 + .5) * TILE_SIZE;
  state.player.y = (35 + .5) * TILE_SIZE;
  boss.bossSlam = { x: state.player.x, y: state.player.y, impactTick: state.tick + 600 };
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);
  await expect(miniMap.getByRole('img', { name: /Moonglass Crypt minimap/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search Crate' })).toBeHidden();
  await page.screenshot({ path: info.outputPath('glassback-warning.png') });
});
