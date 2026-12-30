import { expect, test } from '@playwright/test';
import { openApp } from './app';

/**
 * Sprint has no button: the stick sprints when pushed most of the way out and
 * the keyboard toggles it with Shift. How far a sprint travels, what it costs
 * and when a winded player may sprint again are covered by the deterministic
 * movement unit tests; this only checks the controls reach the HUD.
 */

test('has no dedicated Sprint button', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('[data-sprint-toggle]')).toHaveCount(0);
});

test('Shift toggles keyboard sprint on and off', async ({ page }) => {
  await openApp(page);
  await page.keyboard.press('Shift');
  await expect(page.getByText('Sprint on (Shift)')).toBeVisible();
  await page.keyboard.press('Shift');
  await expect(page.getByText('Sprint off (Shift)')).toBeVisible();
});
