import { expect, test } from '@playwright/test';
import { openApp } from './app';
import { openAdmin } from './menu';
import type { GameState } from '../../src/simulation/state';
import { expectSavedState, readSavedState } from './save';

/** Admin opens on Give: search, tap, and the running game has it, with nothing to push. */
test('Give finds things by name and applies them at once', async ({ page }, info) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
  await expect(admin.getByRole('tab', { name: 'Give', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(admin.getByRole('button', { name: /^Push/ })).toBeHidden();
  await page.screenshot({ path: info.outputPath('give.png') });

  await expectSavedState(page, () => true);
  const wood = (await readSavedState(page))!.inventory.wood ?? 0;
  const search = admin.getByLabel('Search Admin');
  await search.pressSequentially('wood');
  await admin.getByRole('button', { name: '×100', exact: true }).click();
  const tile = admin.locator('[data-give-entry="item:wood"]');
  await tile.getByRole('button', { name: /^Give Wood/ }).click();
  await expect(tile).toContainText(`Have ${wood + 100}`);
  await expectSavedState(page, state => state.inventory.wood === wood + 100);

  // Every digit and letter has to reach the box, not the game's hotbar and movement keys.
  await search.fill('');
  await search.pressSequentially('fireball');
  await expect(search).toHaveValue('fireball');
  await admin.locator('[data-give-entry="spell:fireball"]').getByRole('button', { name: /^Give/ }).click();
  await admin.locator('[data-give-entry="spell-level:fireball"]').getByRole('button', { name: /^Give/ }).click();
  await expect(admin.locator('[data-give-entry="spell-level:fireball"]')).toContainText('Level 10');
  await page.screenshot({ path: info.outputPath('give-search.png') });

  // The same words carry over to the value editors.
  await admin.getByRole('button', { name: 'Search in Balance' }).click();
  await expect(admin.locator('summary:visible').filter({ hasText: /^Fireball/ })).toBeVisible();
  await expect(admin.getByText('Bag weight', { exact: true })).toBeHidden();
  await expect(admin.locator('[data-admin-search] [role=status]')).toHaveText(/^\d+ found$/);
  await page.screenshot({ path: info.outputPath('global-search.png') });
  await search.fill('');
  await expect(admin.getByText('Bag weight', { exact: true })).toBeVisible();

  // Pushing Character afterwards keeps what Give handed over.
  await admin.getByRole('tab', { name: 'Character' }).click();
  await admin.getByLabel('Coins', { exact: true }).fill('4321');
  await admin.getByRole('button', { name: 'Push Character' }).click();
  await expectSavedState(page, (saved) => {
    const state = saved as unknown as GameState;
    return state.coins === 4321 && state.inventory.wood === wood + 100 && state.unlockedMagic.includes('fireball');
  });
});

test('Give takes things away and remembers favourites', async ({ page }) => {
  await openApp(page);
  await openAdmin(page, 'Give');
  const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
  await admin.getByRole('button', { name: 'Gear', exact: true }).click();
  const boots = admin.locator('[data-give-entry="gear:scout-boots"]');
  await boots.getByRole('button', { name: /^Give/ }).click();
  await expect(boots).toContainText('Have 1');
  await boots.getByRole('button', { name: /^Favourite/ }).click();
  await admin.getByRole('button', { name: 'Favourites', exact: true }).click();
  await expect(admin.locator('[data-give-entry]')).toHaveCount(1);
  await admin.getByRole('button', { name: 'Take away', exact: true }).click();
  await boots.getByRole('button', { name: /^Take/ }).click();
  await expect(boots).toContainText('Have 0');
});

test('Give stays usable on a phone held sideways', async ({ page }, info) => {
  await page.setViewportSize({ width: 800, height: 360 });
  await openApp(page);
  await openAdmin(page, 'Give');
  const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
  await admin.getByLabel('Search Admin').fill('stone');
  await page.screenshot({ path: info.outputPath('give-landscape.png') });
  const tile = admin.locator('[data-give-entry="item:stone"]');
  await tile.getByRole('button', { name: /^Give Stone/ }).click();
  await expect(tile).toContainText(/Have [1-9]/);
});
