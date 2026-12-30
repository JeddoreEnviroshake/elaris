import { tapWorld } from './interact';
import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp } from './app';
import { gatherStarterTree, openAppInStarterGrove } from './gather';
import { buildPalette, openBuildPalette, openMenuTab, grantBlueprints } from './menu';
import { releaseSaveWriter, expectSavedState, readSavedState } from './save';
import { blueprintsGrantedAtLevel } from '../../src/content/blueprintGates';

/** Open the Build tab; the palette itself is scoped. */
async function openBuildTab(page: Page): Promise<void> {
  await openBuildPalette(page);
}

const palette = buildPalette;

/**
 * Seed resources through a valid saved snapshot, then exercise ownership
 * through UI. The live save controller can flush the pre-patch state over the
 * edit on its way out, so the patch is re-applied until the reloaded game
 * actually comes up rich.
 */
async function loadRichBuilder(page: Page): Promise<void> {
  await openApp(page);
  await grantBlueprints(page, 'field-cache');
  await expectSavedState(page, (state) => state.unlockedItemIds.includes('field-cache'));

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await patchRichSave(page);
    await reloadApp(page);
    const seeded = await readSavedState(page);
    if ((seeded?.inventory.wood ?? 0) >= 90) return;
  }
  throw new Error('the rich-builder snapshot never survived a reload');
}

async function patchRichSave(page: Page): Promise<void> {
  await releaseSaveWriter(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('snapshots', 'readwrite');
      const store = transaction.objectStore('snapshots');
      const request = store.get('current');
      request.onsuccess = () => {
        const save = request.result as {
          state: {
            inventory: Record<string, number>;
            buildings: Array<{ id: string; definitionId: string; tileX: number; tileY: number }>;
          };
        };
        // Top up the carried resources rather than replacing the object: the
        // snapshot is validated against the full item list on load, and a
        // missing key sends the returning player back to a fresh save.
        Object.assign(save.state.inventory, { wood: 99, stone: 99, fiber: 99 });
        // The Workbench is a 2x1 facility that now requires player-built floor
        // under every occupied cell. This L-shaped pad covers both its default
        // orientation and the 1x2 rotation exercised below. Retries must not
        // stack duplicate ids, so the pad is replaced rather than appended.
        save.state.buildings = save.state.buildings.filter((building) => !building.id.startsWith('e2e-floor-'));
        save.state.buildings.push(
          { id: 'e2e-floor-a', definitionId: 'wood-floor', tileX: 80, tileY: 81 },
          { id: 'e2e-floor-b', definitionId: 'wood-floor', tileX: 81, tileY: 81 },
          { id: 'e2e-floor-c', definitionId: 'wood-floor', tileX: 80, tileY: 82 },
        );
        store.put(save, 'current');
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    });
  });
}

test('Blueprints masks what is undiscovered and only known ones reach the Build palette', async ({ page }) => {
  await openApp(page);
  await openMenuTab(page, 'Blueprints');
  const blueprints = page.getByLabel('Blueprints');
  const initialKnown = blueprintsGrantedAtLevel(1).length;
  await expect(blueprints.getByText(new RegExp(`^${initialKnown}/\\d+ blueprints known$`))).toBeVisible();

  // Undiscovered entries give up their names, and nothing is for sale.
  await expect(page.getByRole('button', { name: /^Wood Wall,/ })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Undiscovered blueprint' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Unlock / })).toHaveCount(0);
  await openBuildTab(page);
  await expect(palette(page).getByRole('button', { name: /Wood Wall/ })).toBeHidden();

  await grantBlueprints(page, 'field-cache');
  await openMenuTab(page, 'Blueprints');
  await expect(blueprints.getByText(new RegExp(`^${initialKnown + 1}/\\d+ blueprints known$`))).toBeVisible();
  await expect(page.getByRole('button', { name: /^Storage Box \(small\),/ })).toBeVisible();
  await openBuildTab(page);
  // Known, so it is listed — and still disabled, because the bag lacks wood.
  await expect(palette(page).getByRole('button', { name: /Storage Box \(small\)/ })).toBeDisabled();
});

test('R rotates and a world click only aims the ghost until Place is pressed', async ({ page }) => {
  await loadRichBuilder(page);
  await grantBlueprints(page, 'workbench');
  await openBuildTab(page);
  await palette(page).getByRole('button', { name: /Workbench/ }).click();

  const place = page.getByRole('button', { name: 'Place' });
  await expect(place).toBeEnabled();

  await page.keyboard.press('r');

  // Aim beyond the existing 1.35-tile magnet to the valid floor pad. A near-edge
  // tap intentionally snaps back to that pad and would still enable Place.
  await tapWorld(page, {x:83.5*16,y:78.5*16}, {x:80*16,y:80*16});
  await expect(place).toBeDisabled();
  // Approach the valid pad from above the floating material buttons.
  await tapWorld(page, {x:80.5*16,y:80.8*16}, {x:80*16,y:80*16});
  await expect(place).toBeEnabled();
  await expect(place).toBeVisible();
  expect((await readSavedState(page))!.buildings.some((b) => b.definitionId === 'workbench')).toBe(false);

  await place.click();
  await expectSavedState(page, (state) => state.buildings.some((b) => b.definitionId === 'workbench' && b.rotated === true));
});

test('Undo removes the latest placement and restores its full cost', async ({ page }) => {
  await loadRichBuilder(page);
  await openBuildTab(page);
  await palette(page).getByRole('button', { name: /Storage Box \(small\)/ }).click();
  const before = (await readSavedState(page))!.inventory.wood;

  await page.getByRole('button', { name: 'Place' }).click();
  await expectSavedState(page, (state) => state.buildings.some((building) => building.definitionId === 'field-cache'));
  await page.getByRole('button', { name: 'Undo' }).click();

  await expectSavedState(page, (state) => !state.buildings.some((building) => building.definitionId === 'field-cache')
    && state.inventory.wood === before);
});

for (const key of ['e', 'Space']) {
  test(`${key} confirms the active placement ghost`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard shortcuts are a desktop affordance');
    await loadRichBuilder(page);
    await grantBlueprints(page, 'workbench');
    await openBuildTab(page);
    await palette(page).getByRole('button', { name: /Workbench/ }).click();
    await expect(page.getByRole('button', { name: 'Place' })).toBeEnabled();

    await page.keyboard.press(key);

    await expectSavedState(page, (state) => state.buildings.some((b) => b.definitionId === 'workbench'));
  });
}

test('placing hides the thumb controls and offers the material family as quick swaps', async ({ page }) => {
  await loadRichBuilder(page);
  await grantBlueprints(page, 'thatch-wall');
  await grantBlueprints(page, 'thatch-floor');
  await openBuildTab(page);
  await palette(page).getByRole('button', { name: /Thatch Wall/ }).click();
  // A wall covers an area, so the Place button first sets its starting corner.
  await expect(page.getByRole('button', { name: 'Set start', exact: true })).toBeEnabled();

  // The spell and the thumb action (which also carries jump) step aside while a ghost is out.
  await expect(page.locator('[data-action-button]')).toBeHidden();
  await expect(page.locator('[data-magic-attack]')).toBeHidden();

  // The row swaps within the material without a trip back to the palette.
  const related = page.getByRole('group', { name: 'Related parts' });
  await expect(related.getByRole('button', { name: 'Wall' })).toHaveAttribute('aria-pressed', 'true');
  await related.getByRole('button', { name: 'Floor' }).click();
  await expect(related.getByRole('button', { name: 'Floor' })).toHaveAttribute('aria-pressed', 'true');
  await expect(related.getByRole('button', { name: 'Wall' })).toHaveAttribute('aria-pressed', 'false');
  // A floor covers an area too: the title counts its parts once one is chosen.
  await expect(page.locator('[data-placing-title]')).toHaveText('Choose parts · Total: choose an area');

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('[data-action-button]')).toBeVisible();
});

test('tapping the d-pad walks the ghost up-screen before Place commits it', async ({ page }) => {
  await loadRichBuilder(page);
  await openBuildTab(page);
  await palette(page).getByRole('button', { name: /Storage Box \(small\)/ }).click();
  await expect(page.getByRole('button', { name: 'Place' })).toBeEnabled();
  const start = (await readSavedState(page))!;
  const playerTileY = Math.floor(start.player.y / 16);

  // The pad rests 16px in and 32px up from the corner with a 56px radius; the
  // up arrow sits near the top of that circle.
  for (let taps = 0; taps < 3; taps += 1) {
    const arrow = await page.locator('[data-dpad-arrow="up"]').boundingBox();
    if (!arrow) throw new Error('The up arrow is not visible');
    // The moving pad knob may cover the decorative arrow; a real thumb still
    // reaches the pad's coordinate-based input handler through that knob.
    await page.mouse.click(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
  }
  await page.getByRole('button', { name: 'Place' }).click();

  // The ghost starts one tile in front of a down-facing player, so three
  // upward nudges must land it above them.
  await expectSavedState(page, (state) => state.buildings.some(
    (building) => building.definitionId === 'field-cache' && building.tileY < playerTileY,
  ));
});

test('Cancel exits build mode and returns to the main game', async ({ page }) => {
  await loadRichBuilder(page);
  await openBuildTab(page);
  await palette(page).getByRole('button', { name: /Storage Box \(small\)/ }).click();
  await expect(page.getByRole('button', { name: 'Place' })).toBeVisible();

  await page.getByRole('button', { name: 'Cancel' }).click();

  await expect(page.getByRole('button', { name: 'Place' })).toBeHidden();
  await expect(page.getByLabel('Build palette')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Gather' })).toBeVisible();
});

test('Q leaves build mode, and mouse users see the shortcut badges', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboard shortcuts are desktop-only.');
  await loadRichBuilder(page);
  await (await openBuildPalette(page)).getByRole('button', { name: /Storage Box \(small\)/ }).click();
  const place = page.getByRole('button', { name: 'Place' });
  await expect(place).toBeVisible();

  // The badge is CSS with empty alt text: the button keeps its exact name.
  await page.keyboard.press('Shift');
  await expect(page.locator('html')).toHaveClass(/elaris-kbm/);
  const badge = await place.evaluate((element) => getComputedStyle(element, '::after').content);
  expect(badge).toContain('LMB');
  await expect(page.getByRole('button', { name: 'Cancel' })).toHaveAttribute('data-key-hint', 'Q');

  await page.keyboard.press('q');
  await expect(place).toBeHidden();
  await expect(page.getByRole('button', { name: 'Gather' })).toBeVisible();
});

test('the touch Place button confirms and placement persists across reload', async ({ page }) => {
  await openAppInStarterGrove(page);
  await gatherStarterTree(page);
  await grantBlueprints(page, 'field-cache');
  await openBuildTab(page);
  await palette(page).getByRole('button', { name: /Storage Box \(small\)/ }).click();
  await page.getByRole('button', { name: 'Place' }).click();
  await expectSavedState(page, (state) => state.buildings.some((b) => b.definitionId === 'field-cache'));
  await reloadApp(page);

  const persisted = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(document.documentElement.dataset.worldDatabase ?? 'elaris:default', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise<boolean>((resolve, reject) => {
      const request = db.transaction('snapshots').objectStore('snapshots').get('current');
      request.onsuccess = () => {
        const save = request.result as { state?: { buildings?: Array<{ definitionId: string }> } };
        db.close();
        resolve(save.state?.buildings?.some((building) => building.definitionId === 'field-cache') ?? false);
      };
      request.onerror = () => reject(request.error);
    });
  });
  expect(persisted).toBe(true);
});

test('B and C open Build and Craft, and tabs stay mutually exclusive', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard shortcuts are a desktop affordance');
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
  // Structures and handcraft recipes are separate pages of the Make group.
  const handcraft = page.getByRole('tabpanel', { name: 'Craft', exact: true }).getByText('Handcraft');
  await page.keyboard.press('b');
  await expect(palette(page)).toBeVisible();
  await expect(handcraft).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(palette(page)).toBeHidden();

  await page.keyboard.press('c');
  await expect(handcraft).toBeVisible();
  await expect(palette(page)).toBeHidden();
  await openMenuTab(page, 'Build');
  await expect(palette(page)).toBeVisible();
  await expect(handcraft).toBeHidden();
  await openMenuTab(page, 'Blueprints');
  await expect(page.getByRole('tabpanel', { name: 'Blueprints', exact: true })).toBeVisible();
  await expect(palette(page)).toBeHidden();
});
