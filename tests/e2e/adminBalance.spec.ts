import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app';
import { adminCategory, openAdmin } from './menu';
import { expectSavedState } from './save';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Admin stat editor' });

/** Balance: one category at a time, changed-only, and a review list before publishing. */
test('Balance groups values by category, marks changes and reviews them', async ({ page }, info) => {
  await openApp(page);
  await openAdmin(page, 'Balance');
  const admin = dialog(page);
  const nav = admin.getByRole('navigation', { name: 'Balance categories' });
  await expect(nav.getByRole('button', { name: 'Stats & levels', exact: true })).toHaveAttribute('aria-current', 'true');
  await expect(admin.getByText('Bag weight', { exact: true })).toBeVisible();
  await expect(admin.getByText('Masterworks', { exact: true })).toBeHidden();
  await page.screenshot({ path: info.outputPath('balance.png') });

  await adminCategory(page, 'Spells & magic');
  await expect(admin.getByText('Bag weight', { exact: true })).toBeHidden();
  for (const heading of ['Bolt', 'Spells', 'Spell levels', 'Runes']) {
    await expect(admin.locator('[data-admin-heading]:visible').filter({ hasText: new RegExp(`^${heading}$`) })).toHaveCount(1);
  }
  const bolt = admin.locator('[data-admin-card="Bolt"]');
  await bolt.locator('summary').click();
  const mp = bolt.getByLabel('MP per shot', { exact: true });
  await mp.fill('5');
  const mpField = bolt.locator('[data-admin-field="MP per shot"]');
  await expect(mpField.locator('.elaris-admin-change')).toContainText('2 → 5');
  await expect(nav.getByRole('button', { name: 'Spells & magic', exact: true }).locator('.elaris-admin-badge-changed')).toHaveText('1');

  await adminCategory(page, 'Stats & levels');
  await admin.getByLabel('Weight Limit', { exact: true }).fill('150');
  await admin.getByRole('button', { name: /^Changed only/ }).click();
  await expect(admin.locator('[data-admin-field]:visible')).toHaveCount(2);
  await expect(mp).toBeVisible();
  await page.screenshot({ path: info.outputPath('changed-only.png') });

  // Each change has its own reset.
  await admin.locator('[data-admin-field="Weight Limit"]').getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(admin.locator('[data-admin-field]:visible')).toHaveCount(1);

  await admin.getByRole('button', { name: 'Review & Publish (1)' }).click();
  const row = admin.locator('.elaris-admin-review-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Bolt');
  await expect(row).toContainText('2 → 5');
  await expect(admin.getByRole('button', { name: 'Publish 1 change', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('review.png') });

  // Back keeps the edit; Discard drops it.
  await admin.getByRole('button', { name: 'Back to editing' }).click();
  await admin.getByRole('button', { name: /^Changed only/ }).click();
  await expect(mp).toHaveValue('5');
  await admin.getByRole('button', { name: 'Discard changes' }).click();
  await expect(admin.getByRole('button', { name: 'Review & Publish (0)' })).toBeDisabled();
});

test('search reaches every Balance category', async ({ page }) => {
  await openApp(page);
  await openAdmin(page, 'Balance');
  const admin = dialog(page);
  await admin.getByLabel('Search Admin').fill('turret damage');
  await expect(admin.getByLabel('Turret damage', { exact: true })).toBeVisible();
  await expect(admin.locator('[data-balance-category]:visible')).toHaveCount(1);
  await admin.getByLabel('Search Admin').fill('range');
  expect(await admin.locator('[data-balance-category]:visible').count()).toBeGreaterThan(2);
});

test('Character presets and teleport act at once and survive a push', async ({ page }, info) => {
  await openApp(page);
  await openAdmin(page, 'Character');
  const admin = dialog(page);
  await expect(admin.getByText('Quick presets', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('character.png') });
  await admin.getByLabel('Coins', { exact: true }).fill('4321');
  await admin.getByRole('button', { name: /^Learn all spells/ }).click();
  await expect(admin.getByRole('checkbox', { name: 'Meteor', exact: true })).toBeChecked();
  await admin.getByRole('button', { name: 'Push Character' }).click();
  await expectSavedState(page, saved => { const state = saved as unknown as { coins: number; unlockedMagic: string[] }; return state.coins === 4321 && state.unlockedMagic.includes('meteor'); });

  await admin.getByRole('button', { name: /^Teleport: Silverfall Heights/ }).click();
  await expect(admin).toBeHidden();
  await expectSavedState(page, state => (state as unknown as { currentArea: { key: string } }).currentArea.key === '0,-1');
});

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]] as const) {
  test(`Balance stays usable on a ${name} screen`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await openApp(page);
    await openAdmin(page, 'Balance');
    const admin = dialog(page);
    const nav = admin.getByRole('navigation', { name: 'Balance categories' });
    await expect(nav).toBeVisible();
    await page.screenshot({ path: info.outputPath(`balance-${name}.png`) });
    await adminCategory(page, 'Danger & raids');
    const safe = admin.getByLabel('Safe phase (seconds)', { exact: true });
    await safe.scrollIntoViewIfNeeded();
    await safe.fill('99');
    await page.screenshot({ path: info.outputPath(`balance-${name}-edit.png`) });
    await admin.getByRole('button', { name: /^Review & Publish/ }).click();
    await expect(admin.locator('.elaris-admin-review-row')).toContainText('Safe phase (seconds)');
    await page.screenshot({ path: info.outputPath(`review-${name}.png`) });
    await admin.getByRole('button', { name: 'Back to editing' }).click();
    await openCharacter(page);
    await page.screenshot({ path: info.outputPath(`character-${name}.png`) });
  });
}

async function openCharacter(page: Page): Promise<void> {
  await dialog(page).getByRole('tab', { name: 'Character', exact: true }).click();
  await expect(dialog(page).getByText('Quick presets', { exact: true })).toBeVisible();
}

/** The Hollow have their own page, and speed goes below 1 px/tick. */
test('The Hollow page takes a speed below 1 px/tick', async ({ page }) => {
  await openApp(page);
  await openAdmin(page, 'Balance');
  const admin = dialog(page);
  await adminCategory(page, 'The Hollow');
  const scavenger = admin.locator('[data-admin-card="Scavenger"]');
  await scavenger.locator('summary').click();
  await scavenger.getByLabel('Speed (px/tick)', { exact: true }).fill('0.3');
  await expect(scavenger.locator('[data-admin-field="Speed (px/tick)"] .elaris-admin-change')).toContainText('1 → 0.3');
  await expect(scavenger).toContainText('Walks 1.1 tiles/s');
  await admin.getByRole('button', { name: /^Review & Publish/ }).click();
  await expect(admin.locator('.elaris-admin-review-row')).toContainText('Speed (px/tick)');
});

test('opening Balance stays quick', async ({ page }) => {
  await openApp(page);
  await openAdmin(page, 'Character');
  const ms = await page.evaluate(() => {
    const tab = [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')].find(element => element.textContent === 'Balance')!;
    const start = performance.now();
    tab.click();
    return performance.now() - start;
  });
  console.log(`Balance render ${Math.round(ms)} ms`);
  expect(ms).toBeLessThan(1500);
});

for (const [name, size] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]] as const) {
  test(`a tool's base damage can be edited on a ${name} screen`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await openApp(page);
    await openAdmin(page, 'Balance');
    const admin = dialog(page);
    await adminCategory(page, 'Tools & combat');
    const sword = admin.locator('[data-admin-card="Iron Sword"]');
    await sword.locator('summary').click();
    const base = sword.locator('[data-admin-field="Hollow (combat)"]').getByLabel('Base damage', { exact: true });
    await base.scrollIntoViewIfNeeded();
    await base.fill('40');
    await expect(sword.locator('[data-admin-field="Hollow (combat)"] .elaris-admin-change')).toContainText('24 → 40');
    await page.screenshot({ path: info.outputPath(`tool-damage-${name}.png`) });
    await admin.getByRole('button', { name: /^Review & Publish/ }).click();
    await expect(admin.locator('.elaris-admin-review-row')).toContainText('Iron Sword');
    await expect(admin.locator('.elaris-admin-review-row')).toContainText('24 → 40');
  });
}
