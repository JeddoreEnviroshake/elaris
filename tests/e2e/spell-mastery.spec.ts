import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import { openMenuTab } from './menu';
import type { GameState } from '../../src/simulation/state';

/**
 * Spells and Runes (runes-plan.md): the spellbook edits the four magic slots,
 * runes included, mid-fight too, and the next cast changes (Multishot II fires
 * three Bolts). Then spell levels, colours and names. Dev server only (it seeds through __game).
 */
type Scene = { state: GameState; lastAim: { x: number; y: number }; stickyTarget: unknown; refreshHudNow(): void; aimForward(): { x: number; y: number } };
type Debug = { __game: { scene: { getScene(key: string): Scene } } };
type Place = (dx: number, dy: number) => { x: number; y: number };

async function seed(page: Page, change: (state: GameState, tile: number, at: Place) => void): Promise<void> {
  await page.evaluate((source) => {
    const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
    scene.stickyTarget = null; scene.lastAim = { x: 1, y: 0 };
    const f = scene.aimForward(), p = scene.state.player;
    const at = (dx: number, dy: number) => ({ x: Math.round(p.x + (f.x * dx - f.y * dy) * 16), y: Math.round(p.y + (f.y * dx + f.x * dy) * 16) });
    // eslint-disable-next-line no-new-func
    new Function('state', 'tile', 'at', source)(scene.state, 16, at);
    scene.refreshHudNow();
  }, `(${change.toString()})(state, tile, at)`);
}

const arrowsInFlight = (page: Page) => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.playerArrowFlight?.arrows.length ?? 0);

test('two Bolts with different runes: change one mid-fight and the next cast fans out', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s, _tile, place) => {
    s.player.mana = 60; s.player.maxMana = 60;
    s.actionCooldownUntilTick = 0; s.equippedToolId = null;
    s.unlockedMagic = ['lightning', 'meteor'];
    s.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'meteor', runes: [] }, null, null];
    s.selectedMagic = 'lightning';
    s.wildCreatures = [];
    s.spellMastery = { lightning: { xp: 300, paths: [] } };
    s.magicSlots[2] = { spell: 'lightning', runes: ['damage', 'double-shot'] };
    s.runeBook = { xp: 50, chosen: 0, learned: { damage: 0, multishot: 200, stun: 0, range: 0, 'double-shot': 0 } };
    // An enemy close by: changing runes is allowed mid-fight.
    const point = place(12, 0);
    s.raiders = [{ id: 'c', kindId: 'drifter', ...point, hp: 999, maxHp: 999, level: 1, targetBuildingId: null,
      nextAttackTick: 1e9, roaming: true, homeX: point.x, homeY: point.y }];
  });

  await page.locator('[data-hotbar-page-toggle]').click();
  await page.locator('[data-spellbook-open]').click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  await expect(book.locator('[data-spellbook-spell="lightning"] [data-spellbook-level]')).toContainText(/Level 3 · \+20% damage · hits for 10.*0\/350 XP to level 4/);
  await book.locator('[data-spellbook-slot="0"]').click();
  await expect(book.locator('[data-slot-blank]')).toHaveCount(3);
  await book.locator('[data-slot-add-rune="multishot"]').click();
  await expect(book.locator('[data-spellbook-cast]')).toContainText('3 shots');
  await book.locator('[data-slot-add-rune="stun"]').click();
  await expect(book.locator('[data-slot-editor]')).toContainText('Slot 6 · Bolt + Multishot II + Stun I');
  await expect(book.locator('[data-slot-pick-spell="meteor"]')).toBeEnabled();
  // The magic bar has filled once: pick any rune.
  await book.locator('[data-rune-choose]').click();
  await book.getByRole('button', { name: 'Unlock the Leech rune' }).click();
  await expect(book.locator('[data-rune-choices]')).toHaveCount(0);
  await book.locator('[data-slot-add-rune="leech"]').click();
  await expect(book.locator('[data-slot-blank]')).toHaveCount(0);
  await expect(book.locator('[data-slot-add-rune="damage"]')).toBeDisabled();
  await page.screenshot({ path: 'output/runes-spellbook.png' });
  await book.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('[data-rune-slot="0"]')).toHaveAttribute('data-slot-runes', 'multishot,stun,leech');
  await expect(page.locator('[data-rune-slot="2"]')).toHaveAttribute('data-slot-runes', 'damage,double-shot');

  await page.keyboard.press('6');
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect.poll(() => arrowsInFlight(page)).toBe(3);
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'output/runes-multishot.png' });
  // Slot 8 is a different Bolt.
  await seed(page, (state) => { state.actionCooldownUntilTick = 0; state.playerArrowFlight = null; });
  await page.keyboard.press('8');
  await expect(page.locator('[data-rune-slot="2"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-rune-slot="0"]')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  // Double Shot: one Bolt now, a second a moment later, for one payment.
  // The first may land or fade before the second leaves, so count shots fired rather than in flight.
  const fired = () => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.playerArrowFlight?.nextId ?? 0);
  await expect.poll(fired, { intervals: [10] }).toBe(1);
  await expect.poll(fired, { intervals: [10] }).toBe(2);
  await page.screenshot({ path: 'output/runes-double-shot.png' });
  await page.waitForTimeout(600);
  expect(await fired()).toBe(2);
  expect(errors).toEqual([]);
});

test('the Magic menu: every spell on Spells, every rune and its level on Runes', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s) => {
    s.unlockedMagic = ['lightning', 'meteor'];
    s.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'meteor', runes: [] }, null, null];
    s.wildCreatures = []; s.raiders = [];
    s.runeBook = { xp: 60, chosen: 0, learned: { ricochet: 320, damage: 3000 } };
  });

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('[data-menu-group="magic"]').click();
  const tab = page.locator('[data-menu-view="magic"]');
  await expect(tab).toBeVisible();
  // Chain Lightning lives on as the Ricochet rune, so the book never lists it.
  await expect(tab.locator('[data-spellbook-spell="chain-lightning"]')).toHaveCount(0);
  await expect(tab.locator('[data-spellbook-spell="lightning"]')).toContainText('Level 1');
  await expect(tab.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await page.screenshot({ path: 'output/magic-tab.png' });
  await openMenuTab(page, 'Runes');
  const runes = page.locator('[data-menu-view="runes"]');
  await expect(runes.locator('[data-rune]')).toHaveCount(11);
  await expect(runes.locator('[data-rune="ricochet"]')).toContainText(/Ricochet II.*120\/400 XP/);
  await expect(runes.locator('[data-rune="damage"]')).toContainText('Top level');
  await runes.getByRole('button', { name: 'Unlock the Stun rune' }).click();
  await expect(runes.locator('[data-rune="stun"]')).toHaveAttribute('data-level', '1');
  await expect(runes.getByRole('button', { name: 'Unlock the Leech rune' })).toBeDisabled();
  await page.screenshot({ path: 'output/runes-tab.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'output/runes-tab-390.png' });
  await openMenuTab(page, 'Spells');
  await page.screenshot({ path: 'output/magic-tab-390.png' });
  expect(errors).toEqual([]);
});

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`a Bolt that defeats an enemy levels up in the fight, with a banner and XP bars (${size.width}px)`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(size);
    await openApp(page, 'render=3d', 60_000);
    await waitForDebugHandles(page);
    await seed(page, (s, _tile, place) => {
      s.player.mana = 60; s.player.maxMana = 60;
      s.actionCooldownUntilTick = 0; s.equippedToolId = null;
      s.unlockedMagic = ['lightning']; s.magicSlots = [{ spell: 'lightning', runes: [] }, null, null, null]; s.selectedMagic = 'lightning';
      s.wildCreatures = [];
      s.spellMastery = { lightning: { xp: 285, paths: [] } };
      const point = place(2, 0);
      s.raiders = [{ id: 'c', kindId: 'drifter', ...point, hp: 6, maxHp: 6, level: 1, targetBuildingId: null,
        nextAttackTick: 1e9, roaming: true, homeX: point.x, homeY: point.y }];
    });
    await expect(page.locator('[data-magic-xp]')).toHaveAttribute('data-magic-xp', 'lightning:2:92');
    await page.getByRole('button', { name: 'Cast Bolt' }).click();
    const banner = page.locator('[data-spell-level-up]');
    await expect(banner).toHaveCSS('opacity', '1');
    await expect(banner).toContainText('Bolt reached level 3');
    await expect(banner).toContainText('+20% damage');
    await page.screenshot({ path: `output/spell-level-up-${size.width}.png` });
    await expect(page.locator('[data-magic-xp]')).toHaveAttribute('data-magic-xp', 'lightning:3:0');
    await page.locator('[data-hotbar-page-toggle]').click();
    await page.locator('[data-spellbook-open]').click();
    const bolt = page.getByRole('dialog', { name: 'Spellbook' }).locator('[data-spellbook-spell="lightning"]');
    await expect(bolt.locator('[data-spellbook-level]')).toContainText('1/350 XP to level 4');
    await page.screenshot({ path: `output/spell-level-book-${size.width}.png` });
    expect(errors).toEqual([]);
  });
}
