import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

/**
 * Spell modifiers (spell-modifiers-plan.md, Phase 3): the spellbook editor
 * slots learned modifiers anywhere, mid-fight included, and the next cast
 * changes (Fork fires three Bolts). Dev server only (it seeds through __game).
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

test('the editor slots a modifier mid-fight, with no workbench, and the next Bolt forks', async ({ page }) => {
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
    s.equippedMagic = ['lightning', 'meteor'];
    s.selectedMagic = 'lightning';
    s.wildCreatures = [];
    s.spellMastery = { lightning: { xp: 300, paths: [] } };
    s.learnedModifiers = ['fork', 'storm', 'reach'];
    // An enemy close by: changing modifiers is allowed mid-fight.
    const point = place(12, 0);
    s.raiders = [{ id: 'c', kindId: 'drifter', ...point, hp: 999, maxHp: 999, level: 1, targetBuildingId: null,
      nextAttackTick: 1e9, roaming: true, homeX: point.x, homeY: point.y }];
  });

  await page.locator('[data-hotbar-page-toggle]').click();
  await page.locator('[data-spellbook-open]').click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  const bolt = book.locator('[data-spellbook-spell="lightning"]');
  await expect(bolt.locator('[data-spellbook-level]')).toContainText(/Level 3 · \+20% damage · hits for 10 · 2 modifier slots.*0\/350 XP to level 4 · slot 3 at level 6/);
  await bolt.locator('[data-spellbook-customise]').click();
  await expect(bolt.locator('[data-spellbook-empty-slot]')).toHaveCount(2);
  await bolt.locator('[data-spellbook-slot-modifier="fork"]').click();
  await expect(bolt.locator('[data-spellbook-unslot="fork"]')).toBeVisible();
  await expect(bolt.locator('[data-spellbook-cast="lightning"]')).toContainText('3 at once');
  await bolt.locator('[data-spellbook-slot-modifier="storm"]').click();
  await expect(bolt.locator('[data-spellbook-empty-slot]')).toHaveCount(0);
  await expect(bolt.locator('[data-spellbook-slot-modifier="reach"]')).toBeDisabled();
  await expect(bolt.locator('[data-spellbook-modifiers]')).toHaveAttribute('data-spellbook-modifiers', 'fork,storm');
  await page.screenshot({ path: 'output/spell-modifiers-editor.png' });
  await book.getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect.poll(() => arrowsInFlight(page)).toBe(3);
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'output/spell-modifiers-fork.png' });
  expect(errors).toEqual([]);
});

test('a glyph slots like any modifier, and the spell takes a tint and a name', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s) => {
    s.unlockedMagic = ['lightning', 'meteor'];
    s.equippedMagic = ['lightning', 'meteor'];
    s.selectedMagic = 'meteor';
    s.wildCreatures = []; s.raiders = [];
    s.spellMastery = { meteor: { xp: 0, paths: [] } };
    s.learnedModifiers = ['reach'];
    s.elementalTemples.temples.fire.bossDefeated = true;
  });

  await page.locator('[data-hotbar-page-toggle]').click();
  await page.locator('[data-spellbook-open]').click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  const meteor = book.locator('[data-spellbook-spell="meteor"]');
  await meteor.locator('[data-spellbook-customise]').click();
  await meteor.locator('[data-spellbook-slot-modifier="reach"]').click();
  await expect(meteor.locator('[data-spellbook-unslot="reach"]')).toBeVisible();
  await expect(meteor.locator('[data-spellbook-modifiers]')).toHaveAttribute('data-spellbook-modifiers', 'reach');
  await expect(meteor.locator('[data-spellbook-tint="frost"]')).toBeDisabled();
  await meteor.locator('[data-spellbook-tint="ember"]').click();
  await expect(meteor.locator('[data-spellbook-tint="ember"]')).toHaveAttribute('aria-pressed', 'true');
  await meteor.locator('[data-spellbook-name]').fill('Ash Rain');
  await meteor.locator('[data-spellbook-name-save]').click();
  await expect(meteor.locator('[data-spellbook-modifiers]')).toContainText('Ash Rain');
  await page.screenshot({ path: 'output/spell-glyphs-customise.png' });
  await book.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cast Meteor' })).toContainText('Ash Rain');
  expect(errors).toEqual([]);
});

test('the menu Magic tab lists every spell, every modifier and every colour', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s) => {
    s.unlockedMagic = ['lightning', 'meteor'];
    s.equippedMagic = ['lightning', 'meteor'];
    s.wildCreatures = []; s.raiders = [];
    s.spellMastery = { meteor: { xp: 300, paths: [], modifiers: ['storm'] } };
    s.learnedModifiers = ['storm', 'chain'];
  });

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('[data-menu-group="magic"]').click();
  const tab = page.locator('[data-menu-view="magic"]');
  await expect(tab).toBeVisible();
  // Chain Lightning lives on as Bolt with Chain and Storm, so the book never lists it.
  await expect(tab.locator('[data-spellbook-spell="chain-lightning"]')).toHaveCount(0);
  await expect(tab.locator('[data-magic-modifier]')).toHaveCount(24);
  await expect(tab.locator('[data-magic-reaction]')).toHaveCount(7);
  await expect(tab.locator('[data-magic-modifier="chain"]')).toHaveAttribute('data-learned', 'true');
  await expect(tab.locator('[data-magic-modifier="fork"]')).toHaveAttribute('data-learned', 'false');
  await expect(tab.locator('[data-magic-tint="gilded"]')).toContainText('Bring any spell to level 6');
  const meteor = tab.locator('[data-spellbook-spell="meteor"]');
  await expect(meteor.locator('[data-spellbook-modifiers]')).toContainText('Storm');
  await page.screenshot({ path: 'output/magic-tab.png' });
  expect(errors).toEqual([]);
});

test('signature colours tint Bolt, Shield and Levitation, and the spellbook names each echo', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s) => {
    s.player.mana = 60; s.player.maxMana = 60;
    s.unlockedMagic = ['lightning', 'shield', 'levitation'];
    s.equippedMagic = ['lightning', 'shield', 'levitation'];
    s.wildCreatures = []; s.raiders = [];
    s.elementalTemples.temples.fire.bossDefeated = true;
    s.spellMastery = {
      lightning: { xp: 1_800, paths: [], tint: 'gilded' },
      shield: { xp: 0, paths: [], tint: 'ember' },
      levitation: { xp: 0, paths: [], tint: 'verdant' },
    };
  });

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('[data-menu-group="magic"]').click();
  const tab = page.locator('[data-menu-view="magic"]');
  await expect(tab.locator('[data-magic-tint="verdant"]')).toContainText('Echo of Ward');
  const shield = tab.locator('[data-spellbook-spell="shield"]');
  await shield.locator('[data-spellbook-customise]').click();
  await expect(shield.locator('[data-spellbook-echo]')).toContainText('Echo of Blood');
  await page.screenshot({ path: 'output/echo-spellbook.png' });
  await page.keyboard.press('Escape');

  await seed(page, (s) => { s.selectedMagic = 'shield'; s.actionCooldownUntilTick = 0; });
  await page.getByRole('button', { name: 'Cast Shield' }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'output/echo-shield-ember.png' });
  await seed(page, (s) => { s.selectedMagic = 'levitation'; s.actionCooldownUntilTick = 0; s.magicShieldUntilTick = 0; });
  await page.getByRole('button', { name: 'Cast Levitation' }).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'output/echo-levitation-verdant.png' });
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
      s.unlockedMagic = ['lightning']; s.equippedMagic = ['lightning']; s.selectedMagic = 'lightning';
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
    await expect(banner).toContainText('+20% damage · modifier slot 2 is open in the Magic tab');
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
