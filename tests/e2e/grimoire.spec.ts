import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import { openAdmin, openMenuTab } from './menu';
import { OLD_MODIFIERS_ENABLED } from '../../src/content/runes';
import type { GameState } from '../../src/simulation/state';

const RETIRED = 'Grimoire, Masterworks and wands are switched off while Runes replace them (runes-plan.md)';

/**
 * Finding combos (spell-modifiers-plan.md, Phase 6): the Grimoire tab, finding
 * a Masterwork, and drawing and casting a wand. Dev server only (it seeds
 * through __game).
 */
type Scene = { state: GameState; lastAim: { x: number; y: number }; stickyTarget: unknown; refreshHudNow(): void };
type Debug = { __game: { scene: { getScene(key: string): Scene } } };

async function seed(page: Page, change: (state: GameState) => void): Promise<void> {
  await page.evaluate((source) => {
    const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
    scene.stickyTarget = null; scene.lastAim = { x: 1, y: 0 };
    // eslint-disable-next-line no-new-func
    new Function('state', source)(scene.state);
    scene.refreshHudNow();
  }, `(${change.toString()})(state)`);
}
const read = <T>(page: Page, pick: (state: GameState) => T): Promise<T> => page.evaluate((source) =>
  new Function('state', `return (${source})(state)`)((globalThis as unknown as Debug).__game.scene.getScene('world').state) as T, pick.toString());

async function start(page: Page): Promise<string[]> {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s) => {
    s.player.mana = 60; s.player.maxMana = 60;
    s.actionCooldownUntilTick = 0; s.equippedToolId = null;
    s.unlockedMagic = ['lightning', 'meteor'];
    s.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'meteor', runes: [] }, null, null];
    s.selectedMagic = 'lightning';
    s.wildCreatures = []; s.raiders = [];
    s.spellMastery = { lightning: { xp: 300, paths: [], modifiers: ['chain', 'storm'] } };
    s.learnedModifiers = ['chain', 'storm', 'stun'];
  });
  return errors;
}

test('casting a hidden combo finds its Masterwork, and the Grimoire puts a combo back with Use', async ({ page }) => {
  test.skip(!OLD_MODIFIERS_ENABLED, RETIRED);
  const errors = await start(page);
  await openMenuTab(page, 'Grimoire');
  const book = page.locator('[data-menu-view="grimoire"]');
  await expect(book.locator('[data-masterwork]')).toHaveCount(12);
  const tempest = book.locator('[data-masterwork="tempest"]');
  await expect(tempest).toContainText('???');
  await expect(tempest).not.toContainText('Tempest');
  // The editor gives nothing away either.
  await openMenuTab(page, 'Spells');
  const bolt = page.locator('[data-menu-view="magic"] [data-spellbook-spell="lightning"]');
  await bolt.locator('[data-spellbook-customise]').click();
  await expect(bolt.locator('[data-spellbook-cast]')).toContainText('jumps 3×');
  await expect(bolt.locator('[data-spellbook-cast]')).not.toContainText('Tempest');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect(page.getByText(/Masterwork found: Tempest/)).toBeVisible();
  await page.screenshot({ path: 'output/grimoire-masterwork-found.png' });

  await openMenuTab(page, 'Grimoire');
  await expect(tempest).toContainText('Tempest');
  const page1 = book.locator('[data-grimoire-combo="lightning:chain+storm"]');
  await expect(page1).toContainText(/cast \d+×/);
  await expect(page1.getByRole('button', { name: 'Tempest is in use' })).toBeDisabled();
  await seed(page, (s) => {
    s.grimoire.combos['lightning:chain+stun'] = [9, 31];
    s.grimoire.combos['meteor:cluster'] = [2, 80];
  });
  await openMenuTab(page, 'Spells');
  await openMenuTab(page, 'Grimoire');
  await expect(book.locator('[data-grimoire-combo]').first()).toContainText('Stunning Chain Bolt');
  await book.locator('[data-grimoire-control="best"]').click();
  await expect(book.locator('[data-grimoire-combo]').first()).toContainText('Scattering Meteor');
  // Cluster is not learned, so it cannot be used yet.
  await expect(book.getByRole('button', { name: 'Use Scattering Meteor' })).toBeDisabled();
  await page.screenshot({ path: 'output/grimoire-tab.png' });
  await book.locator('[data-grimoire-control="lightning"]').click();
  await expect(book.locator('[data-grimoire-combo]')).toHaveCount(2);
  await book.getByRole('button', { name: 'Use Stunning Chain Bolt' }).click();
  expect(await read(page, s => s.spellMastery.lightning!.modifiers)).toEqual(['chain', 'stun']);
  expect(errors).toEqual([]);
});

test('a wand is drawn with X, casts modifiers the player has not learned, and crumbles', async ({ page }) => {
  test.skip(!OLD_MODIFIERS_ENABLED, RETIRED);
  const errors = await start(page);
  await page.locator('[data-hotbar-page-toggle]').click();
  const rune = page.locator('[data-wand-rune]');
  await expect(rune).toBeHidden();
  await seed(page, (s) => {
    s.wands = [{ id: 'wand-1', spell: 'lightning', modifiers: ['fork', 'frost'], charges: 2 },
      { id: 'wand-2', spell: 'meteor', modifiers: ['stun', 'earth'], charges: 8 }];
    s.wandsFound = 2;
  });
  await expect(rune).toBeVisible();
  await page.keyboard.press('x');
  await expect(rune).toHaveAttribute('aria-pressed', 'true');
  const cast = page.getByRole('button', { name: 'Cast Bolt' });
  await expect(cast).toContainText('2 MP · 2 left');
  await page.screenshot({ path: 'output/wand-drawn.png' });
  await cast.click();
  await expect.poll(() => read(page, s => s.grimoire.combos['lightning:fork+frost']?.[0] ?? 0)).toBe(1);
  expect(await read(page, s => s.wands[0]!.charges)).toBe(1);

  // The belt: what each holds, and Break for dust.
  await openMenuTab(page, 'Spells');
  const belt = page.locator('[data-menu-view="magic"]');
  await expect(belt.locator('[data-wand="wand-1"]')).toContainText('Fork (not learned)');
  // Mountainfall is still a secret.
  await expect(belt.locator('[data-wand="wand-2"]')).toContainText('Stunning Stone Meteor');
  await page.screenshot({ path: 'output/wand-belt.png' });
  await belt.locator('[data-wand="wand-2"] [data-wand-break]').click();
  await expect(belt.locator('[data-wand]')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await seed(page, (s) => { s.actionCooldownUntilTick = 0; });
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect(page.getByText(/The wand crumbled/)).toBeVisible();
  await expect(rune).toBeHidden();
  expect(errors).toEqual([]);
});

test('the wand rune fits a phone, held sideways too', async ({ page }) => {
  test.skip(!OLD_MODIFIERS_ENABLED, RETIRED);
  const errors = await start(page);
  await seed(page, (s) => { s.wands = [{ id: 'wand-1', spell: 'meteor', modifiers: ['stun', 'frost'], charges: 8 }]; s.wandsFound = 1; });
  for (const size of [{ width: 390, height: 844 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(size);
    if (!(await page.locator('[data-wand-rune]').isVisible())) await page.locator('[data-hotbar-page-toggle]').click();
    const box = (await page.locator('[data-wand-rune]').boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(28);
    const strip = (await page.locator('[data-hotbar-strip]').boundingBox())!;
    expect(strip.x).toBeGreaterThanOrEqual(0);
    expect(strip.x + strip.width).toBeLessThanOrEqual(size.width);
    await page.screenshot({ path: `output/wand-rune-${size.width}.png` });
  }
  expect(errors).toEqual([]);
});

test('Admin tunes runes and spell levels, and hides the retired sections', async ({ page }) => {
  const errors = await start(page);
  await openAdmin(page, 'Balance', 'Spells & magic');
  await expect(page.locator('[data-admin-masterworks]')).toHaveCount(0);
  await expect(page.locator('[data-admin-wands]')).toHaveCount(0);
  await expect(page.locator('[data-admin-rune]')).toHaveCount(11);
  await expect(page.locator('[data-admin-spell-levels]')).toContainText('Base damage per level (%)');
  expect(errors).toEqual([]);
});
