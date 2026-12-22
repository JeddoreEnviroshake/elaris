import { expect, test } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { replaceSavedState } from './save';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition } from '../../src/content/temples';
import { unlockMagic } from '../../src/simulation/magicStatus';

/** A temple's treasure is found once: its message stays until the player dismisses it. */
test('the Updraft message waits to be dismissed', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);

  const state = createInitialState(733);
  state.onboarding = createOpeningChapter(733, true);
  // Below level 8, so the fall of Elaris does not open its own story first.
  state.player.level = 7;
  unlockMagic(state, 'fireball');
  const temple = templeDefinition('fire');
  Object.assign(state.elementalTemples.temples.earth, { entered: true, discovered: true, gateOpen: true, bossDefeated: true, rewardClaimed: true });
  Object.assign(state.elementalTemples.temples.fire, { entered: true, discovered: true, gateOpen: true, bossDefeated: true });
  const [areaX, areaY] = temple.areaKey.split(',').map(Number);
  enterWorldArea(state, areaX!, areaY!);
  state.wildCreatures = []; state.raiders = [];
  state.player.x = (temple.door.tileX + .5) * 16; state.player.y = (temple.door.tileY + 1.5) * 16;
  expect(enterTemple(state, 'fire').ok).toBe(true);
  const altar = temple.layout!.parts.find(part => part.kind === 'reward-altar')!;
  state.player.x = (altar.x + .5) * 16; state.player.y = (altar.y + 2.5) * 16; state.player.facing = 'up';
  await replaceSavedState(page, state);
  await reloadApp(page);

  const action = page.locator('[data-action-button]');
  await expect(action).toHaveText('Take Levitation');
  await action.click();
  const message = page.getByRole('dialog', { name: 'Conversation with The Updraft' });
  await expect(message).toContainText('You take Levitation from The Updraft.');
  // Well past the ordinary toast, which is gone in 1.3 s.
  await page.waitForTimeout(4_000);
  await expect(message).toContainText('You take Levitation from The Updraft.');
  await page.screenshot({ path: testInfo.outputPath('updraft-message.png') });

  const next = message.getByRole('button', { name: /Next/ });
  while (await next.count()) await next.click();
  await expect(message).toContainText('Walk the Long Flue home');
  await message.getByRole('button', { name: /Continue/ }).click();
  await expect(message).toBeHidden();
  expect(errors).toEqual([]);
});
