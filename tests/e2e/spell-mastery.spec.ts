import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

/**
 * Spell mastery, Phase 3 of magic-and-tools-plan.md: a rank reached marks the
 * spellbook, its path cards stay locked away from a workbench, a pick at one
 * changes the spell (Meteor Shower calls three meteors). Dev server only (it
 * seeds through __game).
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

const impacts = (page: Page) => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.spellField?.impacts.length ?? 0);

test('a Meteor rank opens a path pick at a workbench and Shower calls three meteors', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s) => {
    s.player.mana = 60; s.player.maxMana = 60;
    s.gameBalance.characterDefaults.manaRegenBaseHundredths = 0; s.player.attributes.manaRegen = 0;
    s.actionCooldownUntilTick = 0; s.equippedToolId = null;
    s.unlockedMagic = ['lightning', 'meteor'];
    s.equippedMagic = ['lightning', 'meteor'];
    s.selectedMagic = 'meteor';
    s.wildCreatures = []; s.raiders = [];
    s.spellMastery = { meteor: { uses: 40, paths: [] } };
  });

  // The rank waiting on a path marks the spellbook button.
  await page.locator('[data-hotbar-page-toggle]').click();
  await expect(page.locator('[data-spellbook-open]')).toHaveAttribute('data-path-waiting', 'true');
  await page.locator('[data-spellbook-open]').click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  const meteor = book.locator('[data-spellbook-spell="meteor"]');
  await expect(meteor.locator('[data-spellbook-rank]')).toHaveText(/Rank II · 40\/150 enemy hits to Rank III/);
  const shower = meteor.locator('[data-spellbook-path="meteor:0"]');
  await expect(shower).toBeDisabled();
  await expect(meteor).toContainText('Study at a Workbench to choose a path');
  await page.screenshot({ path: 'output/spell-mastery-locked.png' });

  // A workbench at the player's feet opens the pick.
  await seed(page, (s, tile) => {
    s.buildings.push({ id: 'e2e-bench', definitionId: 'workbench', tileX: Math.floor(s.player.x / tile), tileY: Math.floor(s.player.y / tile) });
  });
  await expect(shower).toBeEnabled();
  await page.screenshot({ path: 'output/spell-mastery-pick.png' });
  await shower.click();
  await expect(meteor.locator('[data-spellbook-rank]')).toHaveText(/Rank II · Shower · 40\/150/);
  await expect(page.locator('[data-spellbook-open]')).toHaveAttribute('data-path-waiting', 'false');
  await page.screenshot({ path: 'output/spell-mastery-chosen.png' });
  await book.getByRole('button', { name: 'Close' }).click();

  // Shower: one cast, three meteors falling.
  await seed(page, (s, _tile, place) => {
    s.actionCooldownUntilTick = 0;
    const point = place(5, 0);
    s.raiders = [{ id: 'c', kindId: 'scavenger', ...point, hp: 999, maxHp: 999, level: 1, targetBuildingId: null,
      nextAttackTick: 1e9, roaming: true, homeX: point.x, homeY: point.y }];
  });
  await page.getByRole('button', { name: 'Cast Meteor' }).click();
  await expect.poll(() => impacts(page)).toBe(3);
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'output/spell-mastery-shower.png' });
  expect(errors).toEqual([]);
});

test('a glyph is crafted and set at a workbench, and the spell takes a tint and a name', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s, tile) => {
    s.unlockedMagic = ['lightning', 'meteor'];
    s.equippedMagic = ['lightning', 'meteor'];
    s.selectedMagic = 'meteor';
    s.wildCreatures = []; s.raiders = [];
    s.spellMastery = { meteor: { uses: 40, paths: [0] } };
    s.unlockedItemIds.push('reach-glyph');
    s.inventory['arcane-dust'] = 2; s.inventory['lens'] = 1; s.inventory['quillfinch-quill'] = 1;
    s.elementalTemples.temples.fire.bossDefeated = true;
    s.buildings.push({ id: 'e2e-bench', definitionId: 'workbench', tileX: Math.floor(s.player.x / tile), tileY: Math.floor(s.player.y / tile) });
  });

  await page.locator('[data-hotbar-page-toggle]').click();
  await page.locator('[data-spellbook-open]').click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  const craft = book.locator('[data-spellbook-craft-glyph="reach"]');
  await expect(craft).toBeEnabled();
  await craft.click();
  await expect(craft).toContainText('held 1');
  await expect(craft).toBeDisabled();

  const meteor = book.locator('[data-spellbook-spell="meteor"]');
  await meteor.locator('[data-spellbook-customise]').click();
  await meteor.locator('[data-spellbook-socket="reach"]').click();
  await expect(meteor.locator('[data-spellbook-unsocket="reach"]')).toBeVisible();
  await expect(meteor.locator('[data-spellbook-glyphs]')).toHaveAttribute('data-spellbook-glyphs', 'reach');
  await expect(meteor.locator('[data-spellbook-tint="frost"]')).toBeDisabled();
  await meteor.locator('[data-spellbook-tint="ember"]').click();
  await expect(meteor.locator('[data-spellbook-tint="ember"]')).toHaveAttribute('aria-pressed', 'true');
  await meteor.locator('[data-spellbook-name]').fill('Ash Rain');
  await meteor.locator('[data-spellbook-name-save]').click();
  await expect(meteor.locator('[data-spellbook-glyphs]')).toContainText('Ash Rain');
  await page.screenshot({ path: 'output/spell-glyphs-customise.png' });
  await book.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cast Meteor' })).toContainText('Ash Rain');
  expect(errors).toEqual([]);
});

test('the menu Magic tab lays out every spell, its full path tree and every glyph, and takes a path at a workbench', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s, tile) => {
    s.unlockedMagic = ['lightning', 'meteor'];
    s.equippedMagic = ['lightning', 'meteor'];
    s.wildCreatures = []; s.raiders = [];
    s.spellMastery = { meteor: { uses: 40, paths: [] } };
    s.buildings.push({ id: 'e2e-bench', definitionId: 'workbench', tileX: Math.floor(s.player.x / tile), tileY: Math.floor(s.player.y / tile) });
  });

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('[data-menu-tab="magic"]').click();
  const tab = page.locator('[data-menu-view="magic"]');
  await expect(tab).toBeVisible();
  // Locked spells still show what they will become.
  await expect(tab.locator('[data-magic-path-tree="flame-nova"]')).toContainText('Phoenix');
  await expect(tab.locator('[data-magic-glyph]')).toHaveCount(5);
  await expect(tab.locator('[data-magic-tint="gilded"]')).toContainText('Bring any spell to Rank III');
  const meteor = tab.locator('[data-spellbook-spell="meteor"]');
  await expect(meteor.locator('[data-magic-path="meteor:0:0"]')).toHaveAttribute('data-chosen', 'false');
  await page.screenshot({ path: 'output/magic-tab.png' });
  await meteor.locator('[data-spellbook-path="meteor:1"]').click();
  await expect(meteor.locator('[data-magic-path="meteor:0:1"]')).toHaveAttribute('data-chosen', 'true');
  await expect(meteor.locator('[data-spellbook-rank]')).toContainText('Cataclysm');
  await page.screenshot({ path: 'output/magic-tab-chosen.png' });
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
      lightning: { uses: 150, paths: [0, 0], tint: 'gilded' },
      shield: { uses: 0, paths: [], tint: 'ember' },
      levitation: { uses: 0, paths: [], tint: 'verdant' },
    };
  });

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('[data-menu-tab="magic"]').click();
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
