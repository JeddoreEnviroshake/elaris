import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';

/** Menu → Settings → Sound: turning sound off silences clicks and survives a reload. */
async function startedBuffers(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __sfxStarts: number }).__sfxStarts);
}

test('the sound switch mutes the game and is remembered', async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as unknown as { __sfxStarts: number };
    target.__sfxStarts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      target.__sfxStarts += 1;
      return start.apply(this, args);
    };
  });
  await openApp(page);
  const menu = page.getByRole('button', { name: 'Menu' });
  await menu.click();
  await page.getByRole('tab', { name: 'Settings' }).or(page.getByRole('button', { name: 'Settings', exact: true })).first().click();

  const soundOn = page.getByRole('checkbox', { name: 'Sound on' });
  const volume = page.getByRole('slider', { name: 'Sound volume' });
  await expect(soundOn).toBeChecked();
  await expect(volume).toHaveValue('80');

  // Sound is on: clicking a button plays.
  const beforeOn = await startedBuffers(page);
  await soundOn.click();
  await expect.poll(() => startedBuffers(page), { timeout: 10_000 }).toBeGreaterThan(beforeOn);
  await expect(soundOn).not.toBeChecked();
  await expect(volume).toBeDisabled();

  // Sound is off: more clicks stay silent.
  await page.waitForTimeout(300);
  const beforeOff = await startedBuffers(page);
  await page.keyboard.press('Escape');
  await menu.click();
  await page.waitForTimeout(500);
  expect(await startedBuffers(page)).toBe(beforeOff);

  await reloadApp(page);
  expect(await page.evaluate(() => localStorage.getItem('elaris.sound'))).toBe('{"enabled":false,"volume":80}');
});
