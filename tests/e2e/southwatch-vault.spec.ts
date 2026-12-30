import { expect, test } from '@playwright/test';
import { TILE_SIZE } from '../../src/config/platform';
import { SOUTHWATCH_VAULT as vault } from '../../src/content/dungeons';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterDungeonArea } from '../../src/simulation/areas';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { readSavedState, replaceSavedState } from './save';

test('Southwatch Vault has local maps and the cleared chest pays out once', async ({ page, isMobile }, info) => {
  test.setTimeout(150_000);
  await openApp(page, '', 45_000);
  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(state.seed, true);
  state.player.x = (vault.entrance.x + .5) * TILE_SIZE;
  state.player.y = (vault.entrance.y + 1.5) * TILE_SIZE;
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);

  const miniMap = page.getByRole('button', { name: 'Open full-screen map' });
  await miniMap.click();
  await page.getByRole('button', { name: 'Key', exact: true }).click();
  await expect(page.getByText('∩ Dungeon entrance', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close large map' }).click();
  const enter = page.getByRole('button', { name: 'Enter Vault' });
  await expect(enter).toBeVisible();
  if (isMobile) await enter.tap();
  else await page.keyboard.press('e');
  await expect(miniMap.getByRole('img', { name: /Southwatch Vault minimap/ })).toBeVisible();
  await miniMap.click();
  await expect(page.getByRole('heading', { name: vault.name, exact: true })).toBeVisible();
  await expect(page.getByText(/Guards.*Treasure/)).toBeVisible();
  await expect(page.getByText(/Eastern road/)).toBeHidden();
  await page.screenshot({ path: info.outputPath('vault-map.png') });
  await page.getByRole('button', { name: 'Close large map' }).click();
  await expect.poll(async () => (await readSavedState(page) as GameState | null)?.wildCreatures.length).toBe(3);

  // The combat and chest lock are exercised in southwatchVault.test.ts. Start
  // at the cleared chest to exercise its walk-up control on both viewports.
  expect(enterDungeonArea(state, vault.instance.key)).toBe(true);
  state.wildCreatures = [];
  state.player.x = (vault.treasure!.x + .5) * TILE_SIZE;
  state.player.y = (vault.treasure!.y + 1.5) * TILE_SIZE;
  await replaceSavedState(page, state);
  await reloadApp(page, 45_000);

  const openChest = page.getByRole('button', { name: 'Open Chest' });
  await expect(openChest).toBeVisible();
  await page.screenshot({ path: info.outputPath('vault-chest.png') });
  if (isMobile) await openChest.tap();
  else await page.keyboard.press('e');
  await expect(page.getByText(/Treasure Chest opened/).first()).toBeVisible();
  await expect.poll(async () => (await readSavedState(page) as GameState | null)?.containers[0]?.opened).toBe(true);
  await reloadApp(page, 45_000);
  await expect(openChest).toBeHidden();
  await expect(miniMap.getByRole('img', { name: /Southwatch Vault minimap/ })).toBeVisible();
});
