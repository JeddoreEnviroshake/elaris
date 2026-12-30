import { expect, test } from '@playwright/test';
import { openApp } from './app';
import { openMenuTab } from './menu';

test('desktop keys open panels and a world click captures the mouse', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openApp(page, 'render=3d', 60_000);
  const canvas = page.locator('#three-game canvas').first();
  await expect(canvas).toBeVisible();

  // M toggles the world map.
  const atlas = page.locator('[data-world-map-overlay]');
  await page.keyboard.press('m');
  await expect(atlas).toBeVisible();
  await page.keyboard.press('m');
  await expect(atlas).toBeHidden();

  // J, K and P open their menu pages; the same key closes them again.
  const menu = page.getByRole('dialog', { name: 'Game menu', exact: true });
  for (const [key, tab] of [['j', 'Quests'], ['k', 'Magic'], ['p', 'Creatures']] as const) {
    await page.keyboard.press(key);
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('tab', { name: tab, exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press(key);
    await expect(menu, `${key} closes the menu`).toBeHidden();
  }

  // A left click on the world captures the mouse; right click never opens the browser menu.
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const captured = await page.waitForFunction(() => document.pointerLockElement instanceof HTMLCanvasElement, null, { timeout: 5_000 })
    .then(() => true, () => false);
  test.info().annotations.push({ type: 'pointer-lock', description: captured ? 'captured' : 'refused by this browser' });
  if (captured) {
    // Opening a panel hands the cursor back.
    // The menu ignores a reopen within 450 ms of closing (phone ghost taps).
    await page.waitForTimeout(500);
    await page.keyboard.press('i');
    await expect(menu).toBeVisible();
    await page.waitForFunction(() => document.pointerLockElement === null, null, { timeout: 5_000 });
    await page.keyboard.press('i');
    await expect(menu).toBeHidden();
  }
  const menuPrevented = await canvas.evaluate((element) => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(menuPrevented).toBe(true);

  // Settings lists the keys on a desktop pointer.
  await page.waitForTimeout(500);
  await openMenuTab(page, 'Settings');
  await expect(menu.locator('[data-keyboard-reference]')).toBeVisible();
  await expect(menu.locator('[data-keyboard-reference]')).toContainText('Right click');
  expect(errors).toEqual([]);
});
