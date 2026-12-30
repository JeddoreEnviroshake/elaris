import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

/**
 * Area spells, Phase 1 of magic-and-tools-plan.md: the four magic slots,
 * the spellbook, and Bolt with Chain and Storm (what Chain Lightning became in
 * spell-modifiers-plan.md) / Flame Nova / Meteor cast through the real spell
 * button in the 3D world. Dev server only (it seeds through __game).
 */
type Scene = { state: GameState; lastAim: { x: number; y: number }; stickyTarget: unknown; refreshHudNow(): void; aimForward(): { x: number; y: number } };
type Debug = { __game: { scene: { getScene(key: string): Scene } } };

/** `at(dx, dy)`: a point dx tiles along the aim and dy tiles to its side, whatever way the camera faces. */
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

async function raiderHp(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => Object.fromEntries((globalThis as unknown as Debug).__game.scene.getScene('world').state.raiders.map(r => [r.id, r.hp])));
}

test('area spells cast from the rune bar and spellbook', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await seed(page, (s, _tile, place) => {
    s.player.mana = 60; s.player.maxMana = 60;
    s.gameBalance.characterDefaults.manaRegenBaseHundredths = 0; s.player.attributes.manaRegen = 0;
    s.actionCooldownUntilTick = 0; s.equippedToolId = null;
    s.unlockedMagic = ['lightning', 'flame-nova', 'meteor'];
    s.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'flame-nova', runes: [] }, { spell: 'meteor', runes: [] }, null];
    s.selectedMagic = 'lightning';
    s.learnedModifiers = ['chain', 'storm'];
    s.spellMastery = { lightning: { xp: 300, paths: [], modifiers: ['chain', 'storm'] } };
    s.wildCreatures = [];
    // Roamers posted where they stand: the raid sweep leaves them, and the town sanctuary keeps them still.
    // Drifters stand tall enough for a level Bolt; a Scavenger is knee-high.
    const at = (id: string, dx: number, dy: number) => { const point = place(dx, dy); return { id, kindId: 'drifter' as const, ...point,
      hp: 999, maxHp: 999, level: 1, targetBuildingId: null, nextAttackTick: 1e9, roaming: true, homeX: point.x, homeY: point.y }; };
    s.raiders = [at('a', 2, 0), at('b', 4, 1), at('c', 5, -1)];
  });

  // The magic page shows the loadout slots in order.
  await page.locator('[data-hotbar-page-toggle]').click();
  for (const [slot, id] of ['lightning', 'flame-nova', 'meteor'].entries()) {
    await expect(page.locator(`[data-rune-slot="${slot}"]`)).toHaveAttribute('data-magic-rune', id);
  }

  // Bolt with Chain and Storm (key 6) lands on the first and jumps through the other two.
  await page.keyboard.press('6');
  const chain = page.getByRole('button', { name: 'Cast Bolt' });
  await expect(chain).toContainText('MP');
  await chain.click();
  await expect.poll(async () => Object.values(await raiderHp(page)).filter(hp => hp < 999).length).toBe(3);
  await page.waitForTimeout(90);
  await page.screenshot({ path: 'output/area-spells-chain.png' });

  // Flame Nova (key 7) burns the two pulled in close, not the far one.
  await seed(page, (s, _tile, place) => {
    s.actionCooldownUntilTick = 0;
    const [a, b, c] = s.raiders;
    for (const [raider, point] of [[a!, place(1, 0)], [b!, place(-1, 1)], [c!, place(6, 0)]] as const) {
      Object.assign(raider, point, { homeX: point.x, homeY: point.y });
    }
  });
  const before = await raiderHp(page);
  await page.keyboard.press('7');
  await page.getByRole('button', { name: 'Cast Flame Nova' }).click();
  await expect.poll(async () => (await raiderHp(page))['a']).toBeLessThan(before['a']!);
  await page.waitForTimeout(120);
  await page.screenshot({ path: 'output/area-spells-nova.png' });
  expect((await raiderHp(page))['c']).toBe(before['c']);
  await expect.poll(async () => (await raiderHp(page))['b']).toBeLessThan(before['b']! - 8);

  // Meteor (key 8): a ring first, the blow a second later.
  // Send the near two behind the player and let their burns run out, so only c is ahead.
  await seed(page, (s, _tile, place) => {
    s.actionCooldownUntilTick = 0;
    for (const [id, point] of [['a', place(-10, 0)], ['b', place(-10, 2)]] as const) {
      Object.assign(s.raiders.find(r => r.id === id)!, point, { homeX: point.x, homeY: point.y });
    }
  });
  await page.waitForTimeout(2600);
  const target = (await raiderHp(page))['c']!;
  await page.keyboard.press('8');
  await page.getByRole('button', { name: 'Cast Meteor' }).click();
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.spellField?.impacts.length ?? 0)).toBe(1);
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'output/area-spells-meteor-ring.png' });
  expect((await raiderHp(page))['c']).toBe(target);
  await expect.poll(async () => (await raiderHp(page))['c'], { timeout: 5_000 }).toBeLessThan(target);
  await page.waitForTimeout(60);
  await page.screenshot({ path: 'output/area-spells-meteor-land.png' });

  // The spellbook empties a slot and fills it again, once nothing is chasing the player.
  await seed(page, (state) => { state.raiders = []; });
  await page.locator('[data-spellbook-open]').click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  await expect(book).toBeVisible();
  await expect(book.locator('[data-spellbook-spell="shield"]')).toHaveAttribute('data-locked', 'true');
  await page.screenshot({ path: 'output/area-spells-spellbook.png' });
  await book.locator('[data-spellbook-slot="2"]').click();
  await book.getByRole('button', { name: 'Clear slot' }).click();
  await expect(page.locator('[data-rune-slot="2"]')).toHaveAttribute('data-magic-rune', '');
  await book.locator('[data-slot-pick-spell="meteor"]').click();
  await expect(page.locator('[data-rune-slot="2"]')).toHaveAttribute('data-magic-rune', 'meteor');
  await book.getByRole('button', { name: 'Close' }).click();
  await expect(book).toBeHidden();
  expect(errors).toEqual([]);
});
