import { expect, type Page } from '@playwright/test';

/**
 * Every browser test loads the app through here. `localBalance` pins the
 * bundled defaults instead of the published Firebase global values, so a spec
 * asserting a balance number cannot be broken by an admin publishing a new
 * revision — and a developer with real Firebase credentials in `.env.local`
 * gets the same result as CI, which has none. `admin` shows the Admin menu,
 * while the production Menu also includes Admin by default.
 */
export const APP_URL = '/?localBalance=1&admin=1';

/** Open the app, optionally with extra query parameters (`render=3d`, …). */
export async function openApp(page: Page, query = '', loadingTimeout = 15_000): Promise<void> {
  // Existing scenarios start overhead, then toggle where needed. Keep this
  // fixture explicit now that a fresh player's default is first person.
  await page.addInitScript(() => {
    if (localStorage.getItem('elaris.adminViewMode') === null) localStorage.setItem('elaris.adminViewMode', 'overhead');
  });
  await page.goto(query ? `${APP_URL}&${query}` : APP_URL);
  await enterWorld(page, loadingTimeout);
}

/** Existing gameplay specs explicitly choose a world through the new boot menu. */
export async function enterWorld(page: Page, loadingTimeout = 15_000): Promise<void> {
  const menu = page.getByRole('main', { name: 'World menu' });
  await expect(menu).toBeVisible();
  const resume = menu.getByRole('button', { name: /^Continue / }).first();
  if (await resume.count()) await resume.click();
  else {
    await menu.getByRole('button', { name: 'New Game', exact: true }).click();
    await menu.getByLabel('World name', { exact: true }).fill('Test world');
    await menu.getByRole('button', { name: 'Create world', exact: true }).click();
  }
  await expect(menu).toBeHidden({ timeout: loadingTimeout });
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
}

export async function reloadApp(page: Page, loadingTimeout = 15_000): Promise<void> {
  await page.reload();
  await enterWorld(page, loadingTimeout);
}

export async function navigateApp(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await enterWorld(page);
}

/**
 * Wait for main.ts's dev-only debug handles *and* for the world scene to have
 * finished `create()`. Boot awaits the save load and the global-balance fetch,
 * so the handles appear well after the page `load` event, and Phaser runs
 * `create()` later still — calling a scene method before then finds half-built
 * fields like `hud` undefined. The Menu button is the scene's own ready signal.
 * Only the dev server exposes these handles; production builds strip them.
 */
export async function waitForDebugHandles(page: Page): Promise<void> {
  await page.waitForFunction(() => '__game' in globalThis && '__renderer3d' in globalThis);
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
}

/** Touch jump: a quick drag upward that starts on the action button. */
export async function swipeJump(page: Page): Promise<void> {
  const box = await page.locator('[data-action-button]').boundingBox();
  if (!box) throw new Error('Action button is not on screen');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 60, { steps: 4 });
  await page.mouse.up();
}
