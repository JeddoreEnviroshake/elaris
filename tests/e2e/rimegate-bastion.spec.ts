import { expect, test } from '@playwright/test';
import { TILE_SIZE } from '../../src/config/platform';
import { RIMEGATE_BASTION as bastion, dungeonBossId } from '../../src/content/dungeons';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { performDungeonInteraction } from '../../src/simulation/dungeons';
import { claimQuestReward, pendingQuestRewards, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { replaceSavedState } from './save';

test('Rimegate Bastion switches both maps and renders the Rimehorn’s frost ring', async ({ page, isMobile }, info) => {
  test.setTimeout(100_000);
  page.setDefaultTimeout(20_000);
  await openApp(page, '', 45_000);
  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(state.seed, true);
  expect(enterWorldArea(state, 0, -1)).toBe(true);
  reconcileQuestProgress(state);
  for (const quest of pendingQuestRewards(state)) claimQuestReward(state, quest.id);
  state.player.x = (bastion.entrance.x + .5) * TILE_SIZE;
  state.player.y = (bastion.entrance.y + 1.5) * TILE_SIZE;
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);

  const enter = page.getByRole('button', { name: 'Enter Bastion' });
  await expect(enter).toBeVisible();
  if (isMobile) await enter.tap();
  else await page.keyboard.press('e');
  const miniMap = page.getByRole('button', { name: 'Open full-screen map' });
  await expect(miniMap.getByRole('img', { name: /Rimegate Bastion minimap/ })).toBeVisible();
  await miniMap.click();
  await expect(page.getByRole('heading', { name: bastion.name, exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /Rimegate Bastion map.*boss.*treasure/ })).toBeVisible();
  await expect(page.getByText(/Eastern road/)).toBeHidden();
  await page.screenshot({ path: info.outputPath('bastion-map.png') });
  await page.getByRole('button', { name: 'Close large map' }).click();

  expect(performDungeonInteraction(state).ok).toBe(true);
  const boss = state.wildCreatures.find(creature => creature.id === dungeonBossId(bastion.instance.key))!;
  state.wildCreatures = [boss];
  state.player.x = boss.x + TILE_SIZE;
  state.player.y = boss.y;
  boss.bossSlam = { x: boss.x, y: boss.y, impactTick: state.tick + 600 };
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);
  await expect(miniMap.getByRole('img', { name: /Rimegate Bastion minimap/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('rimehorn-ring.png') });

  boss.hp = Math.floor(boss.maxHp / 2);
  boss.bossSlam = { ...boss.bossSlam, core: true };
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);
  await expect(miniMap.getByRole('img', { name: /Rimegate Bastion minimap/ })).toBeVisible();
  await page.screenshot({ path: info.outputPath('rimehorn-core.png') });
});
