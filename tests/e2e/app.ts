import { expect, type Page } from '@playwright/test';
import { TEST_SKIP_TUTORIAL_KEY } from '../../src/content/tutorial';

/**
 * Every browser test loads the app through here. `localBalance` pins the
 * bundled defaults instead of the published Firebase global values, so a spec
 * asserting a balance number cannot be broken by an admin publishing a new
 * revision — and a developer with real Firebase credentials in `.env.local`
 * gets the same result as CI, which has none. `admin` shows the Admin menu,
 * while the production Menu also includes Admin by default.
 */
export const APP_URL = '/?localBalance=1&admin=1';

/**
 * A cold browser spends most of its first load linking shaders: 6-8 s on a
 * desktop GPU, against about 2.5 s for a reload that finds them cached, and more when specs share the GPU.
 */
const WORLD_LOAD_TIMEOUT = 45_000;

/** Open the app, optionally with extra query parameters (`render=3d`, …). */
export async function openApp(page: Page, query = '', loadingTimeout = WORLD_LOAD_TIMEOUT): Promise<void> {
  // Existing scenarios start overhead, then toggle where needed. Keep this
  // fixture explicit now that a fresh player's default is first person.
  await page.addInitScript(() => {
    if (localStorage.getItem('elaris.testViewMode') === null) localStorage.setItem('elaris.testViewMode', 'overhead');
  });
  await page.goto(query ? `${APP_URL}&${query}` : APP_URL);
  await enterWorld(page, loadingTimeout);
}

/** Pages whose spec wants a new world to start the opening tutorial. */
const skipTutorialOptOut = new WeakSet<Page>();

/** Let the next New Game on this page start the opening tutorial. */
export async function keepTutorial(page: Page): Promise<void> {
  skipTutorialOptOut.add(page);
  await page.addInitScript((key) => localStorage.removeItem(key), TEST_SKIP_TUTORIAL_KEY);
}

/** Existing gameplay specs explicitly choose a world through the new boot menu. */
export async function enterWorld(page: Page, loadingTimeout = WORLD_LOAD_TIMEOUT): Promise<void> {
  const menu = page.getByRole('main', { name: 'World menu' });
  await expect(menu).toBeVisible();
  const resume = menu.getByRole('button', { name: /^Continue / }).first();
  if (await resume.count()) await resume.click();
  else {
    // Specs predate the opening tutorial and expect the full HUD on a new
    // world; tutorial.spec.ts clears this key to play the tutorial itself.
    if (!skipTutorialOptOut.has(page)) await page.evaluate((key) => localStorage.setItem(key, '1'), TEST_SKIP_TUTORIAL_KEY);
    await menu.getByRole('button', { name: 'New Game', exact: true }).click();
    await menu.getByLabel('World name', { exact: true }).fill('Test world');
    await menu.getByRole('button', { name: 'Create world', exact: true }).click();
  }
  await expect(menu).toBeHidden({ timeout: loadingTimeout });
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
}

export async function reloadApp(page: Page, loadingTimeout = WORLD_LOAD_TIMEOUT): Promise<void> {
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

/**
 * Change view mid-spec. Players have no view switch any more (first person is
 * the game), so specs that compare both ask the dev server's own view module.
 */
export async function setViewMode(page: Page, mode: 'overhead' | 'first-person'): Promise<void> {
  await page.evaluate(async (mode) => {
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.setRequested(mode);
  }, mode);
  await page.waitForFunction((firstPerson) =>
    (globalThis as unknown as { __renderer3d: { firstPersonFrame: boolean } }).__renderer3d.firstPersonFrame === firstPerson, mode === 'first-person');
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
