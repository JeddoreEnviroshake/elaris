import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

type Debug = { __game: { scene: { getScene(key: string): { state: GameState; lastAim: { x: number; y: number }; stickyTarget: unknown; refreshHudNow(): void } } } };

/**
 * Casting plays that spell's own Elemental Forces sound. Each started buffer
 * is traced back to the URL it was fetched from: fetch → decode → start.
 */
async function playedUrls(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __played: string[] }).__played);
}

test('casting Bolt plays the elemental bolt sound', async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as unknown as { __played: string[] };
    target.__played = [];
    const bytesUrl = new WeakMap<ArrayBuffer, string>();
    const bufferUrl = new WeakMap<AudioBuffer, string>();
    const fetchOriginal = window.fetch.bind(window);
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const response = await fetchOriginal(...args);
      const url = typeof args[0] === 'string' ? args[0] : args[0] instanceof URL ? args[0].href : args[0].url;
      if (!url.includes('/audio/')) return response;
      const arrayBuffer = response.arrayBuffer.bind(response);
      response.arrayBuffer = async () => { const bytes = await arrayBuffer(); bytesUrl.set(bytes, url); return bytes; };
      return response;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (this: BaseAudioContext, bytes: ArrayBuffer, ...rest: unknown[]) {
      const url = bytesUrl.get(bytes);
      return (decode as (...a: unknown[]) => Promise<AudioBuffer>).call(this, bytes, ...rest).then((buffer) => {
        if (url) bufferUrl.set(buffer, url);
        return buffer;
      });
    } as typeof decode;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      const url = this.buffer ? bufferUrl.get(this.buffer) : undefined;
      if (url) target.__played.push(url);
      return start.apply(this, args);
    };
  });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  // Any gesture unlocks audio and warms the catalog.
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
    const s = scene.state;
    s.player.mana = 10; s.player.maxMana = 10;
    s.actionCooldownUntilTick = 0; s.equippedToolId = null;
    s.unlockedMagic = ['lightning'];
    s.wildCreatures = []; s.raiders = [];
    scene.stickyTarget = null; scene.lastAim = { x: 1, y: 0 };
    scene.refreshHudNow();
  });
  // Let every file finish decoding so the cast isn't dropped as stale.
  await page.waitForTimeout(2_000);
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect.poll(async () => (await playedUrls(page)).filter((url) => /elemental-forces\/bolt-\d\.wav$/.test(url)).length, { timeout: 5_000 })
    .toBeGreaterThan(0);
});
