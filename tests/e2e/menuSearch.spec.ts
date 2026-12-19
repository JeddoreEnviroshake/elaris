import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app';
import { openAdmin, openMenuTab } from './menu';

const menu = (page: Page) => page.getByRole('dialog', { name: 'Game menu', exact: true });

/** The search box of the page that is showing. */
function search(page: Page, name: string) {
  const bar = menu(page).getByRole('search', { name: `Search ${name}`, exact: true });
  return {
    bar,
    input: bar.getByRole('searchbox', { name: `Search ${name}`, exact: true }),
    chip: (label: string) => bar.getByRole('button', { name: label, exact: true }),
  };
}

/** Search and chips on every list page: Bag, Craft, Build, Blueprints and Spells. */
test('each menu page narrows by search and chips, and never reveals the undiscovered', async ({ page }, info) => {
  await openApp(page);
  // A full bag; blueprints stay as a new game has them, so some are undiscovered.
  await openAdmin(page, 'Character');
  const admin = page.getByRole('dialog', { name: 'Admin stat editor' });
  await admin.getByTestId('admin-preset-fill-bag').click();
  await admin.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(admin).toBeHidden();

  await openMenuTab(page, 'Items');
  const bag = search(page, 'Bag');
  await bag.chip('Materials').click();
  await expect(bag.chip('Materials')).toHaveAttribute('aria-pressed', 'true');
  const shown = menu(page).locator('.elaris-inventory-grid > :visible');
  await expect(shown.first()).toBeVisible();
  for (const kind of await shown.evaluateAll((cells) => cells.map((cell) => (cell as HTMLElement).dataset.itemKind))) expect(kind).toBe('resource');
  await bag.input.fill('wood');
  await expect(shown.first()).toBeVisible();
  for (const text of await shown.allTextContents()) expect(text.toLowerCase()).toContain('wood');
  await page.screenshot({ path: info.outputPath('bag-wood.png') });
  await bag.input.fill('qqqq');
  await expect(menu(page).getByText('Nothing here matches “qqqq” under Materials.')).toBeVisible();
  await bag.input.press('Escape');
  await expect(bag.input).toHaveValue('');
  await expect(menu(page)).toBeVisible();
  await bag.chip('All').click();

  await openMenuTab(page, 'Craft');
  const craft = search(page, 'Craft');
  await craft.chip('Supplies').click();
  await expect(menu(page).locator('[data-craft-kind="recipe"]:visible')).toHaveCount(0);
  await craft.chip('All').click();
  await craft.input.fill('axe');
  for (const text of await menu(page).locator('[data-craft-kind]:visible').allTextContents()) expect(text.toLowerCase()).toContain('axe');
  await page.screenshot({ path: info.outputPath('craft-axe.png') });
  await craft.input.fill('');
  await craft.chip('All').click();

  await openMenuTab(page, 'Build');
  const build = search(page, 'Build');
  await build.input.fill('wall');
  const parts = menu(page).locator('[data-build-category]:visible');
  await expect(parts.first()).toBeVisible();
  for (const text of await parts.allTextContents()) expect(text.toLowerCase()).toContain('wall');
  await page.screenshot({ path: info.outputPath('build-wall.png') });
  await build.input.fill('');

  await openMenuTab(page, 'Blueprints');
  const blueprints = search(page, 'Blueprints');
  const undiscovered = menu(page).locator('[aria-label="Undiscovered blueprint"]');
  const hiddenCount = await undiscovered.count();
  expect(hiddenCount).toBeGreaterThan(0);
  for (const words of ['iron', 'workbench', 'storage']) {
    await blueprints.input.fill(words);
    await expect(menu(page).locator('[aria-label="Undiscovered blueprint"]:visible')).toHaveCount(0);
  }
  await blueprints.input.fill('');
  await blueprints.chip('Undiscovered').click();
  await expect(menu(page).locator('[aria-label="Undiscovered blueprint"]:visible')).toHaveCount(hiddenCount);
  await expect(menu(page).locator('[data-known="true"]:visible')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('blueprints-undiscovered.png') });
  await blueprints.chip('All').click();

  await openMenuTab(page, 'Spells');
  const spells = search(page, 'Spells');
  await spells.chip('Modifiers').click();
  await expect(menu(page).locator('[data-spellbook-spell]:visible')).toHaveCount(0);
  await expect(menu(page).locator('[data-magic-modifier]:visible').first()).toBeVisible();
  await spells.chip('All').click();
  await spells.input.fill('fire');
  await expect(menu(page).locator('[data-spellbook-spell]:visible').first()).toBeVisible();
  await expect(menu(page).locator('[data-spellbook-spell][data-element="frost"]:visible')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('spells-fire.png') });
});

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]] as const) {
  test(`menu search fits a ${name}`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await openApp(page);
    for (const [tab, bar] of [['Items', 'Bag'], ['Blueprints', 'Blueprints'], ['Spells', 'Spells']] as const) {
      await openMenuTab(page, tab);
      const { input, chip } = search(page, bar);
      await expect(input).toBeVisible();
      const box = (await input.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      await chip('All').scrollIntoViewIfNeeded();
      await expect(chip('All')).toBeVisible();
      await page.screenshot({ path: info.outputPath(`${name}-${bar.toLowerCase()}.png`) });
    }
  });
}
