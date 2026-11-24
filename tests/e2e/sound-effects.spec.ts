import { expect, test, type Page } from '@playwright/test';
import { openAppInStarterGrove } from './gather';

/**
 * Recorded sound effects are wired end to end: the first gesture fetches and
 * decodes the Kenney files, and buttons, walking and gathering each start a
 * decoded buffer. Playback is counted by wrapping AudioBufferSourceNode.start.
 */
async function startedBuffers(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __sfxStarts: number }).__sfxStarts);
}

test('buttons, footsteps and gathering play recorded sounds', async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as unknown as { __sfxStarts: number };
    target.__sfxStarts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      target.__sfxStarts += 1;
      return start.apply(this, args);
    };
  });
  const sounds: Array<{ url: string; status: number }> = [];
  page.on('response', (response) => {
    if (response.url().includes('/audio/kenney/')) sounds.push({ url: response.url(), status: response.status() });
  });

  await openAppInStarterGrove(page);

  // The first gesture unlocks audio and warms every catalog file.
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect.poll(() => sounds.length, { timeout: 10_000 }).toBeGreaterThan(30);
  expect(sounds.filter((sound) => sound.status !== 200)).toEqual([]);
  await page.keyboard.press('Escape');

  const beforeClick = await startedBuffers(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect.poll(() => startedBuffers(page)).toBeGreaterThan(beforeClick);
  await page.keyboard.press('Escape');

  // Gather first: walking would carry the player out of the grove's reach.
  // Each tap also clicks, so a landed swing shows as more sounds than taps.
  // A tap can lock the target before it swings, so keep tapping like the gather helper does.
  const beforeGather = await startedBuffers(page);
  let taps = 0;
  while (taps < 10 && (await startedBuffers(page)) - beforeGather <= taps) {
    await page.locator('[data-action-button]').click();
    taps += 1;
    await page.waitForTimeout(250);
  }
  expect((await startedBuffers(page)) - beforeGather).toBeGreaterThan(taps);

  const beforeWalk = await startedBuffers(page);
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(1_200);
  await page.keyboard.up('ArrowDown');
  await expect.poll(() => startedBuffers(page)).toBeGreaterThan(beforeWalk + 1);
});
