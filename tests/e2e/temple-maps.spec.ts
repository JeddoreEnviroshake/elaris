import { expect, test } from '@playwright/test';
import { TILE_SIZE } from '../../src/config/platform';
import { createOpeningChapter } from '../../src/content/onboarding';
import { templeDefinition } from '../../src/content/temples';
import { enterWorldArea } from '../../src/simulation/areas';
import { unlockMagic } from '../../src/simulation/magicStatus';
import { claimQuestReward, reconcileQuestProgress } from '../../src/simulation/progression';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { readSavedState, replaceSavedState } from './save';

for (const id of ['earth', 'fire'] as const) {
  const temple = templeDefinition(id);

  test(`${temple.name} switches both maps on entry, reload, and exit`, async ({ page }) => {
    test.setTimeout(150_000);
    page.setDefaultTimeout(20_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openApp(page, '', 45_000);

    const state = createInitialState(733);
    state.onboarding = createOpeningChapter(state.seed, true);
    if (id === 'fire') {
      unlockMagic(state, 'fireball');
      state.elementalTemples.temples.earth.rewardClaimed = true;
      state.elementalTemples.temples.fire.gateOpen = true;
    }
    const [areaX, areaY] = temple.areaKey.split(',').map(Number);
    enterWorldArea(state, areaX!, areaY!);
    reconcileQuestProgress(state);
    expect(claimQuestReward(state, 'leaving-elaris')).toBe(true);
    state.player.x = (temple.door.tileX + .5) * TILE_SIZE;
    state.player.y = (temple.door.tileY + .5 + (temple.door.outsideDy ?? 1)) * TILE_SIZE;
    state.wildCreatures = [];
    state.raiders = [];
    await replaceSavedState(page, state);
    await reloadApp(page, 45_000);

    const action = page.locator('[data-action-button]');
    const mapButton = page.getByRole('button', { name: 'Open full-screen map' });
    const closeMap = page.getByRole('button', { name: 'Close large map' });
    const atlasTitle = page.getByRole('heading', { name: 'The Lands of Elaris' });
    const templeMinimap = mapButton.getByRole('img', { name: `${temple.name} minimap with your position and the exit` });
    const surfaceLegend = page.getByText('∩ Cave entrance', { exact: true });

    await mapButton.click();
    await expect(atlasTitle).toBeVisible();
    await closeMap.click();
    await expect(action).toHaveText(`Enter the ${temple.name}`);
    await action.click();
    await expect(templeMinimap).toBeVisible();
    await mapButton.click();
    await expect(page.getByRole('heading', { name: temple.name, exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: `${temple.name} map with your position and the exit` })).toBeVisible();
    await expect(surfaceLegend).toBeHidden();
    await closeMap.click();

    await expect.poll(async () => (await readSavedState(page) as GameState | null)?.templeInstance?.templeId).toBe(id);
    await reloadApp(page, 45_000);
    await expect(templeMinimap).toBeVisible();
    const exitLabel = id === 'earth' ? 'Exit Temple' : `Leave the ${temple.name}`;
    if ((await action.textContent()) !== exitLabel) {
      await page.keyboard.down('ArrowDown');
      try {
        await expect(action).toHaveText(exitLabel);
      } finally {
        await page.keyboard.up('ArrowDown');
      }
    }
    await action.click();
    await expect(templeMinimap).toBeHidden();
    await mapButton.click();
    await expect(atlasTitle).toBeVisible();
    await page.getByRole('button', { name: 'Key', exact: true }).click();
    await expect(surfaceLegend).toBeVisible();
  });
}
