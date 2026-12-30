import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import { openAdmin } from './menu';
import type { GameState } from '../../src/simulation/state';

/**
 * Practice dummies (spell-modifiers-plan.md): the arena's training posts and
 * a built Practice Dummy take a modified Bolt, show its statuses and keep
 * standing; Admin → Balance tunes every rune. Dev server only (it
 * seeds through __game).
 */
// The built game has no __game, whichever project runs this: always use the dev server.
test.use({ baseURL: async ({ baseURL }, use, info) => {
  await use(info.config.projects.find(project => project.name === 'dev-chrome')?.use.baseURL ?? baseURL);
} });

type Scene = { state: GameState; lastAim: { x: number; y: number }; stickyTarget: unknown; refreshHudNow(): void; aimForward(): { x: number; y: number } };
type Debug = { __game: { scene: { getScene(key: string): Scene } } };

async function seed(page: Page, source: string): Promise<void> {
  await page.evaluate((body) => {
    const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
    scene.stickyTarget = null; scene.lastAim = { x: 1, y: 0 };
    // eslint-disable-next-line no-new-func
    new Function('scene', 'state', 'tile', body)(scene, scene.state, 16);
    scene.refreshHudNow();
  }, source);
}

async function readyBolt(page: Page): Promise<void> {
  await seed(page, `
    state.player.mana = 60; state.player.maxMana = 60; state.actionCooldownUntilTick = 0; state.equippedToolId = null;
    state.wildCreatures = []; state.raiders = [];
    state.unlockedMagic = ['lightning']; state.magicSlots = [{ spell: 'lightning', runes: [] }, null, null, null]; state.selectedMagic = 'lightning';
    state.learnedModifiers = ['storm', 'stun'];
    state.spellMastery = { lightning: { xp: 300, paths: [], modifiers: ['storm', 'stun'] } };`);
}

test('an arena post and a built dummy take a modified Bolt and keep standing', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await readyBolt(page);

  // Stand two tiles in front of the Elaris arena's west training post, facing it.
  await seed(page, `
    const f = scene.aimForward();
    const post = { x: (66 + 4.2) * tile, y: (98 + 3.2) * tile };
    state.player.x = Math.round(post.x - f.x * 2 * tile); state.player.y = Math.round(post.y - f.y * 2 * tile);`);
  await page.waitForTimeout(400);
  await page.locator('[data-hotbar-page-toggle]').click();
  await page.keyboard.press('6');
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect(page.getByText(/Practice · 1 hit · \d+ damage/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.spellField?.effects
    .filter(effect => effect.target === 'dummy').map(effect => effect.kind).sort().join(','))).toBe('shock,stun');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'output/practice-dummy-arena.png' });

  // A Practice Dummy built one tile ahead, so it stands between the player and the post.
  await seed(page, `
    state.actionCooldownUntilTick = 0; state.spellField = null;
    const f = scene.aimForward();
    state.buildings.push({ id: 'practice-e2e', definitionId: 'practice-dummy',
      tileX: Math.floor((state.player.x + f.x * tile) / tile), tileY: Math.floor((state.player.y + f.y * tile) / tile) });`);
  await page.waitForTimeout(4_200);
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  // The arena line is still in the page (faded), so wait on the dummy's own status before reading it again.
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.spellField?.effects
    .filter(effect => effect.target === 'dummy').map(effect => effect.id).join(','))).toMatch(/^(building:practice-e2e,?)+$/);
  await expect(page.getByText(/Practice · \d+ hits? /)).toHaveCSS('opacity', '1');
  await page.waitForTimeout(150);
  await page.screenshot({ path: 'output/practice-dummy-built.png' });
  expect(await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.buildings
    .some(building => building.id === 'practice-e2e'))).toBe(true);
  expect(errors).toEqual([]);
});

test('a soaked arena post electrocutes when Storm Bolt hits it, and the readout names the reaction', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await readyBolt(page);
  // Both posts soaked, as if a Water spell had passed; stand two tiles in front of the west one.
  await seed(page, `
    const f = scene.aimForward();
    const post = { x: (66 + 4.2) * tile, y: (98 + 3.2) * tile };
    state.player.x = Math.round(post.x - f.x * 2 * tile); state.player.y = Math.round(post.y - f.y * 2 * tile);
    state.spellField = { area: state.currentArea.key, nextId: 0, impacts: [], effects: ['west-post', 'south-post'].map(post =>
      ({ target: 'dummy', id: 'arena:' + state.currentArea.key + ':' + post, kind: 'soak', untilTick: state.tick + 6000, nextTick: 0, damage: 0 })) };`);
  await page.waitForTimeout(400);
  await page.locator('[data-hotbar-page-toggle]').click();
  await page.keyboard.press('6');
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect(page.getByText(/Practice · .*Electrocute!/)).toHaveCSS('opacity', '1');
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'output/reaction-electrocute.png' });
  expect(errors).toEqual([]);
});

test('a Bolt with Carry casts the next rune-bar spell, a Flame Nova, where it hits an arena post', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await readyBolt(page);
  await seed(page, `
    state.unlockedMagic = ['lightning', 'flame-nova']; state.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, null, null];
    state.learnedModifiers = ['carry'];
    state.spellMastery = { lightning: { xp: 300, paths: [], modifiers: ['carry'] }, 'flame-nova': { xp: 300, paths: [] } };
    const f = scene.aimForward();
    const post = { x: (66 + 4.2) * tile, y: (98 + 3.2) * tile };
    state.player.x = Math.round(post.x - f.x * 2 * tile); state.player.y = Math.round(post.y - f.y * 2 * tile);
    state.spellField = null;`);
  await page.waitForTimeout(400);
  await page.locator('[data-hotbar-page-toggle]').click();
  await page.keyboard.press('6');
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  // The Bolt's hit, then the carried Nova's on the same post: two hits or more, and the Nova's burn.
  await expect(page.getByText(/Practice · ([2-9]|\d{2,}) hits .*burning/)).toHaveCSS('opacity', '1');
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'output/trigger-carry.png' });
  expect(errors).toEqual([]);
});

test('Admin Balance tunes every rune', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page, '', 45_000); await waitForDebugHandles(page);
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await openAdmin(page);
  const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
  await admin.getByRole('tab', { name: 'Balance' }).click();
  await admin.getByRole('navigation', { name: 'Balance categories' }).getByRole('button', { name: 'Spells & magic', exact: true }).click();
  await expect(admin.locator('[data-admin-rune]')).toHaveCount(11);
  const multishot = admin.locator('[data-admin-rune="multishot"]');
  await multishot.locator('summary').click();
  await expect(multishot.getByLabel('Extra shots per level', { exact: true })).toHaveValue('1');
  await expect(multishot.getByLabel('Damage of each extra shot (%)', { exact: true })).toHaveValue('50');
  const ricochet = admin.locator('[data-admin-rune="ricochet"]');
  await ricochet.locator('summary').click();
  await expect(ricochet.getByLabel('Jumps within (tiles)', { exact: true })).toHaveValue('6');
  await multishot.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/admin-runes.png' });
});
