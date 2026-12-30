import { expect, test } from '@playwright/test';
import { TILE_SIZE } from '../../src/config/platform';
import { GLOWSTONE_CAVE } from '../../src/content/dungeons';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterDungeonArea } from '../../src/simulation/areas';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { readSavedState, replaceSavedState } from './save';

test('Glowstone Cave replaces both surface maps and survives a reload', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  await openApp(page, '', 45_000);
  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(state.seed, true);
  state.player.x = (GLOWSTONE_CAVE.entrance.x + .5) * TILE_SIZE;
  state.player.y = (GLOWSTONE_CAVE.entrance.y + 1.5) * TILE_SIZE;
  state.player.facing = 'up';

  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);

  const miniMap = page.getByRole('button', { name: 'Open full-screen map' });
  const surfaceTitle = page.getByRole('heading', { name: 'The Lands of Elaris' });
  const caveTitle = page.getByRole('heading', { name: 'Glowstone Cave', exact: true });
  const caveMiniMap = miniMap.getByRole('img', { name: /Glowstone Cave minimap/ });
  const closeMap = page.getByRole('button', { name: 'Close large map' });
  const enter = page.getByRole('button', { name: 'Enter Glowstone Cave' });
  const exit = page.getByRole('button', { name: 'Return to the surface' });

  await miniMap.click();
  await expect(surfaceTitle).toBeVisible();
  await page.getByRole('button', { name: 'Key', exact: true }).click();
  await expect(page.getByText('∩ Cave entrance', { exact: true })).toBeVisible();
  await closeMap.click();
  await expect(enter).toBeVisible();
  if (isMobile) await enter.tap();
  else await page.keyboard.press('e');
  await expect(caveMiniMap).toBeVisible();
  await miniMap.click();
  await expect(caveTitle).toBeVisible();
  await expect(page.getByRole('img', { name: 'Glowstone Cave map with your position and the exit' })).toBeVisible();
  await expect(page.getByText(/Eastern road/)).toBeHidden();
  await expect(page.getByText('∩ Cave entrance', { exact: true })).toBeHidden();
  await closeMap.click();

  await expect.poll(async () => (await readSavedState(page) as GameState | null)?.currentArea.key).toBe(GLOWSTONE_CAVE.instance.key);
  await reloadApp(page, 45_000);
  await expect(caveMiniMap).toBeVisible();
  await expect(exit).toBeVisible();
  if (isMobile) await exit.tap();
  else await page.keyboard.press('e');
  await expect(caveMiniMap).toBeHidden();
  await miniMap.click();
  await expect(surfaceTitle).toBeVisible();
  await page.getByRole('button', { name: 'Key', exact: true }).click();
  await expect(page.getByText('∩ Cave entrance', { exact: true })).toBeVisible();
});

test('the Glowstone brood beds give the player a lasting quest clue', async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  await openApp(page, '', 45_000);
  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(state.seed, true);
  state.restoration.fallenAtTick = state.tick;
  state.restoration.residents.tavi.step = 2;
  expect(enterDungeonArea(state, GLOWSTONE_CAVE.instance.key)).toBe(true);
  const evidence = GLOWSTONE_CAVE.evidence!;
  state.player.x = (evidence.x + .5) * TILE_SIZE;
  state.player.y = (evidence.y + .5) * TILE_SIZE;

  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);
  const inspect = page.getByRole('button', { name: 'Inspect the brood beds' });
  await expect(inspect).toBeVisible();
  if (isMobile) await inspect.tap();
  else await page.keyboard.press('e');
  await expect(page.getByRole('status').filter({ hasText: evidence.clue })).toBeVisible();
  await expect.poll(async () => (await readSavedState(page) as GameState | null)?.completedQuestIds).toContain(evidence.questId);

  await reloadApp(page, 45_000);
  await expect(page.getByRole('button', { name: 'Review the evidence' })).toBeVisible();
});
