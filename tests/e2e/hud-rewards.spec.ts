import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';

for (const [width, height] of [[844, 390], [390, 844], [568, 320], [1280, 720]] as const) {
  test(`queued rewards leave aiming, health and controls clear at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
    await openApp(page, 'graphics=performance', 90000);
    await waitForDebugHandles(page);
    const quest = page.getByTestId('quest-complete-banner');
    const blueprint = page.getByTestId('blueprint-unlocked-banner');
    await page.evaluate(async () => {
      const world = (globalThis as any).__game.scene.getScene('world');
      const { reconcileQuestProgress } = await import('/src/simulation/progression.ts' as string);
      const state = world.state;
      state.resourcesCollected.fiber = 5;
      state.questProgress.crafted['wooden-sickle'] = 1;
      state.player.hp = Math.floor(state.player.maxHp * .18);
      state.player.mana = 2;
      state.player.stamina = 2;
      state.unlockedItemIds.push('garden-bed', 'war-table');
      reconcileQuestProgress(state);
      world.refreshHudNow();
    });
    await expect(quest).toBeVisible();
    await expect(blueprint).toBeVisible();
    await expect(page.locator('[data-player-health]')).toHaveAttribute('data-health-level', 'critical');
    await page.screenshot({ path: info.outputPath('hud-' + width + '.png'), scale: 'css', animations: 'disabled' });
    const clashes = await page.evaluate(() => {
      const boxes = [
        '[data-testid=quest-complete-banner]', '[data-testid=blueprint-unlocked-banner]',
        '[data-player-health]', '[data-world-map-frame]', '[data-action-button]', '[data-magic-attack]',
        '[data-hotbar-dock]', '[data-dpad-base]', '[data-compass-strip]', '[data-event-display]',
      ].map(selector => ({ selector, rect: document.querySelector(selector)!.getBoundingClientRect() }));
      const issues: string[] = [];
      for (const [i, { selector, rect: a }] of boxes.entries()) {
        if (!a.width || !a.height) continue;
        if (a.left < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) issues.push(selector + ' clipped');
        if (i < 2 && a.left < innerWidth * .6 && a.right > innerWidth * .4 && a.bottom > innerHeight * .45)
          issues.push(selector + ' covers aim');
        for (const { selector: other, rect: b } of boxes.slice(i + 1)) {
          if (b.width && b.height && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            issues.push(selector + ' overlaps ' + other);
        }
      }
      return issues;
    });
    expect(clashes).toEqual([]);
    const before = await quest.boundingBox();
    await page.evaluate(() => {
      const world = (globalThis as any).__game.scene.getScene('world');
      world.hud.showResourceCollection([{ resource: 'wood', amount: 3, total: 34 }]);
    });
    await expect(page.locator('[data-resource-total-flash]')).toBeVisible();
    expect(await quest.boundingBox()).toEqual(before);
    // HUD buttons never hold keyboard focus; the card's own key collects it.
    if (width === 1280) await page.keyboard.press('g');
    else if (info.project.use.hasTouch) await quest.tap();
    else await quest.click();
    await expect(quest).toBeDisabled();
    await expect(quest).toBeEnabled();
    await expect(quest).toContainText('A Better Tool');
  });
}

test('a desktop player collects with G and an ignored banner folds to a chip', async ({ page }, info) => {
  test.skip(Boolean(info.project.use.hasTouch), 'desktop keys only');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'graphics=performance', 90000);
  await waitForDebugHandles(page);
  const quest = page.getByTestId('quest-complete-banner');
  await page.evaluate(async () => {
    const world = (globalThis as any).__game.scene.getScene('world');
    const { reconcileQuestProgress } = await import('/src/simulation/progression.ts' as string);
    world.state.resourcesCollected.fiber = 5;
    world.state.questProgress.crafted['wooden-sickle'] = 1;
    reconcileQuestProgress(world.state);
    world.refreshHudNow();
  });
  // Keyboard input marks a desktop player; the card then names the key.
  await page.keyboard.press('Shift');
  await page.keyboard.press('Shift');
  await expect(quest).toBeVisible();
  await expect(quest.locator('[data-kbm-only]')).toHaveText('G Collect');
  await expect(quest.locator('[data-touch-only]')).toBeHidden();
  await expect(quest).toHaveClass(/elaris-quest-folded/, { timeout: 9000 });
  await expect(quest.locator('[data-reward-detail]')).toBeHidden();
  const coins = await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.coins);
  await page.keyboard.press('g');
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.coins)).toBe(coins + 1);
  // The next reward in the queue arrives as a full card again.
  await expect(quest).toContainText('A Better Tool', { timeout: 4000 });
  await expect(quest).not.toHaveClass(/elaris-quest-folded/);
});
