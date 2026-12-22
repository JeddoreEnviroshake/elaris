import { expect, test } from '@playwright/test';
import { keepTutorial, openApp } from './app';

/**
 * The opening tutorial (tutorial-plan.md). Other specs start new worlds
 * without it; this one keeps it and checks the first screen a new player sees.
 */
test.describe('opening tutorial', () => {
  test('a new world opens on the first lesson with the HUD held back, and Skip hands it all over', async ({ page }) => {
    await keepTutorial(page);
    await openApp(page);
    const card = page.locator('[data-tutorial-prompt]');
    await expect(card).toContainText('Look around');
    // Gather waits for Lyra; the Menu (Save, Quit, Settings) never hides.
    await expect(page.locator('[data-action-button]')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();

    await card.getByRole('button', { name: 'Skip tutorial' }).click();
    await expect(card).toBeHidden();
    await expect(page.locator('[data-action-button]')).toBeVisible();
  });

  test('other specs start new worlds without it', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('[data-tutorial-prompt]')).toBeHidden();
    await expect(page.locator('[data-action-button]')).toBeVisible();
  });
});
