import { expect, test } from '@playwright/test';
import { openApp } from './app';
import { openMenuTab } from './menu';

const isFullscreen = () => Boolean(document.fullscreenElement);

test('Settings turns fullscreen on and off, and follows the browser leaving it', async ({ page }, info) => {
  await openApp(page);
  await openMenuTab(page, 'Settings');
  const toggle = page.getByRole('checkbox', { name: 'Fullscreen', exact: true });
  await expect(toggle).not.toBeChecked();

  await toggle.click();
  await expect.poll(() => page.evaluate(isFullscreen)).toBe(true);
  await expect(toggle).toBeChecked();
  // The menu and the HUD are part of what went fullscreen.
  await expect(page.getByRole('dialog', { name: 'Game menu', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('fullscreen.png') });

  await toggle.click();
  await expect.poll(() => page.evaluate(isFullscreen)).toBe(false);
  await expect(toggle).not.toBeChecked();

  // Esc and the phone's back gesture leave without touching the checkbox.
  await toggle.click();
  await expect.poll(() => page.evaluate(isFullscreen)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(toggle).not.toBeChecked();
});

test('Settings explains when the browser has no fullscreen', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false }));
  await openApp(page);
  await openMenuTab(page, 'Settings');
  await expect(page.getByRole('checkbox', { name: 'Fullscreen', exact: true })).toBeDisabled();
  await expect(page.getByText('This browser cannot go fullscreen.')).toBeVisible();
});
