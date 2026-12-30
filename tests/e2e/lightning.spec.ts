import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

type Debug = { __game: { scene: { getScene(key: string): { state: GameState; globalBalance: { publish(values: GameState['gameBalance']): Promise<number> }; lastAim: { x: number; y: number }; stickyTarget: unknown; refreshHudNow(): void } } } };

for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`lightning button fires independently at ${viewport.width}px`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize(viewport);
    await openApp(page, 'render=3d', 60_000);
    await waitForDebugHandles(page);
    await page.evaluate(() => {
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world');
      const s = scene.state;
      s.player.mana = 10; s.player.maxMana = 10;
      s.gameBalance.characterDefaults.manaRegenBaseHundredths = 0;
      s.player.attributes.manaRegen = 0;
      s.actionCooldownUntilTick = 0; s.equippedToolId = null;
      s.unlockedMagic = ['lightning'];
      s.wildCreatures = []; s.raiders = [];
      scene.stickyTarget = null; scene.lastAim = { x: 1, y: 0 };
      scene.refreshHudNow();
    });
    const magic = page.getByRole('button', { name: 'Cast Bolt' });
    await expect(magic).toBeVisible();
    await expect(magic).toContainText('2 MP');
    const box = (await magic.boundingBox())!;
    const action = (await page.locator('[data-action-button]').boundingBox())!;
    expect(box.x + box.width).toBeLessThan(action.x);
    const hotbar = (await page.locator('[data-hotbar-dock]').boundingBox())!;
    const overlaps = box.x < hotbar.x + hotbar.width && box.x + box.width > hotbar.x
      && box.y < hotbar.y + hotbar.height && box.y + box.height > hotbar.y;
    expect(overlaps).toBe(false);
    await magic.click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBe(8);
    await page.waitForTimeout(300);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBeLessThanOrEqual(4);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const mana = await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana);
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBe(mana);
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts';
      (await import(path)).firstPersonView.setRequested('first-person');
    });
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      const state = (globalThis as unknown as Debug).__game.scene.getScene('world').state;
      state.player.mana = 2; state.actionCooldownUntilTick = 0;
    });
    await magic.click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBe(0);
    await page.waitForTimeout(300);
    await magic.click();
    await expect(page.getByText('Not enough MP', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts';
      (await import(path)).firstPersonView.setRequested('overhead');
    });
    await page.screenshot({ path: `output/lightning-${viewport.width}.png` });
  });
}


for (const width of [1280, 390]) {
  test(`Global lightning edits change object hits and HUD at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openApp(page, 'render=3d', 60_000); await waitForDebugHandles(page);
    // Replace only the publishing boundary: this test never writes to the real global document.
    await page.evaluate(async () => {
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world'), s = scene.state;
      scene.globalBalance.publish = async () => 123;
      s.player.mana = 20; s.player.maxMana = 20;
      s.gameBalance.characterDefaults.manaRegenBaseHundredths = 0; s.player.attributes.manaRegen = 0;
      s.unlockedMagic = ['lightning'];
      s.wildCreatures = []; s.raiders = []; s.buildings = [];
      s.resourceNodes = [{ id: 'lightning-ui-tree', kind: 'tree', x: s.player.x + 28, y: s.player.y,
        hp: 10, maxHp: 10, respawnAtTick: null }];
      scene.stickyTarget = { kind: 'resource', id: 'lightning-ui-tree' };
      scene.refreshHudNow();
    });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', { name: 'Admin', exact: true }).click();
    const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
    await admin.getByRole('tab', { name: 'Balance' }).click();
    await admin.getByRole('navigation', { name: 'Balance categories' }).getByRole('button', { name: 'Spells & magic', exact: true }).click();
    const spell = admin.locator('details').filter({ has: page.locator('summary').filter({ hasText: /^Bolt/ }) });
    await spell.locator('summary').click();
    await expect(spell.getByLabel('MP per shot', { exact: true })).toHaveValue('2');
    await spell.getByLabel('MP per shot', { exact: true }).fill('4');
    await spell.getByLabel('Range (pixels)', { exact: true }).fill('80');
    await spell.getByLabel('Shot cooldown (ticks, lower is faster)', { exact: true }).fill('20');
    await spell.getByLabel('Bolt speed (pixels per second)', { exact: true }).fill('360');
    await expect(spell.getByRole('checkbox')).toHaveCount(8);
    await spell.locator('[data-admin-field="Tree → wood"]').getByLabel('Damage multiplier (base 1)', { exact: true }).fill('1.5');
    await page.screenshot({ path: `output/lightning-admin-${width}.png` });
    // Publishing goes through the review list first.
    await admin.getByRole('button', { name: /^Review & Publish/ }).click();
    await expect(admin.locator('.elaris-admin-review-row').filter({ hasText: 'MP per shot' })).toContainText('2 → 4');
    await admin.getByRole('button', { name: /^Publish \d+ changes?$/ }).click();
    await expect(admin.getByText('Firebase revision 123 published and applied', { exact: true })).toBeVisible();
    await admin.getByRole('button', { name: 'Close', exact: true }).click();
    const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });
    if (await menu.isVisible()) await page.keyboard.press('Escape');
    const magic = page.getByRole('button', { name: 'Cast Bolt' });
    await expect(magic).toContainText('4 MP');
    // Admin reconciliation adjusts the fixture to the resource definition; set only its current HP back.
    await page.evaluate(() => {
      const s = (globalThis as unknown as Debug).__game.scene.getScene('world').state;
      s.resourceNodes[0]!.hp = 10; s.actionCooldownUntilTick = 0;
    });
    await magic.click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.resourceNodes[0]!.hp)).toBe(8);
    expect(await page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBe(16);
  });
}

for (const width of [1280, 390]) {
  test(`rune switching and sustained magic at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openApp(page, 'render=3d', 60_000); await waitForDebugHandles(page);
    await page.evaluate(() => {
      const scene = (globalThis as unknown as Debug).__game.scene.getScene('world'), s = scene.state;
      s.player.maxMana = 30; s.player.mana = 30; s.actionCooldownUntilTick = 0;
      s.gameBalance.characterDefaults.manaRegenBaseHundredths = 0;
      s.player.attributes.manaRegen = 0; s.unlockedMagic = ['lightning'];
      s.wildCreatures = []; s.raiders = [];
      // Every rune is earned at an elemental temple now; this spec exercises all four.
      s.unlockedMagic = ['lightning', 'levitation', 'fireball', 'shield'];
      s.magicSlots = [{ spell: 'lightning', runes: [] }, { spell: 'levitation', runes: [] }, { spell: 'fireball', runes: [] }, { spell: 'shield', runes: [] }];
      scene.refreshHudNow();
    });
    const runes = page.getByRole('toolbar', { name: 'Magic slots', exact: true });
    const tools = page.getByRole('toolbar', { name: 'Hotbar', exact: true });
    await expect(tools).toBeVisible();
    await expect(runes).toBeHidden();
    const toolBox = (await tools.boundingBox())!;
    await page.mouse.move(toolBox.x + toolBox.width - 20, toolBox.y + toolBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(toolBox.x + 20, toolBox.y + toolBox.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect(runes).toBeVisible();
    await expect(tools).toBeHidden();
    await runes.getByRole('button', { name: /^Select Shield:/ }).click();
    const cast = page.locator('[data-magic-attack]');
    await expect(cast).toContainText('10 MP');
    await cast.click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBe(20);
    await runes.getByRole('button', { name: /^Select Levitation:/ }).click();
    await page.evaluate(() => { (globalThis as unknown as Debug).__game.scene.getScene('world').state.actionCooldownUntilTick = 0; });
    await cast.click();
    await expect(cast).toContainText('Land');
    const box = (await cast.boundingBox())!;
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBeLessThanOrEqual(15);
    await expect(cast).toContainText('Land');
    await page.screenshot({ path: `output/magic-runes-${width}.png` });
    const runeBox = (await runes.boundingBox())!;
    expect(runeBox.y + runeBox.height).toBeLessThanOrEqual(844);
    // Portrait controls sit above the hotbar, with separate touch targets.
    if (width === 390) expect(box.y + box.height).toBeLessThanOrEqual(runeBox.y);
    await cast.click(); await expect(cast).toContainText('Levitation');
    if (width === 1280) await page.keyboard.press('8');
    else await runes.getByRole('button', { name: /^Select Fireball:/ }).click();
    await expect(runes.getByRole('button', { name: /^Select Fireball:/ })).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => { (globalThis as unknown as Debug).__game.scene.getScene('world').state.actionCooldownUntilTick = 0; });
    await cast.click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').state.player.mana)).toBe(0);
    await runes.getByRole('button', { name: /^Select Bolt:/ }).click();
    await expect(page.getByRole('button', { name: 'Cast Bolt' })).toContainText('2 MP');
  });
}
