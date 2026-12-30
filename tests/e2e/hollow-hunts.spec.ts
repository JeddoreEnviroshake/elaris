import { expect, test, type Page } from '@playwright/test';
import { MATERIAL_SETS } from '../../src/content/blueprintGates';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { liveAreaSites } from '../../src/simulation/sites';
import { createInitialState, type GameState, type ResourceId } from '../../src/simulation/state';
import { openApp, reloadApp } from './app';
import { tapCanvasCenter } from './interact';
import { openMenuTab } from './menu';
import { expectSavedState, replaceSavedState } from './save';

/**
 * Building lessons and regional hunts through the real UI
 * (docs/building-materials-and-hollow-hunts.md): a hunt that ends in a learned
 * set and an upgraded wall, and the same reward claimed free without a fight.
 */

const SEED = 2024;
const set = (id: string) => MATERIAL_SETS.find((candidate) => candidate.id === id)!;

function builder(level: number, area: readonly [number, number], bag: Partial<Record<ResourceId, number>>): GameState {
  const state = createInitialState(SEED);
  state.onboarding = createOpeningChapter(SEED, true);
  state.player.level = level;
  state.restoration.fallenAtTick = 0;
  enterWorldArea(state, area[0], area[1]);
  state.wildCreatures = [];
  for (const [resource, amount] of Object.entries(bag) as Array<[ResourceId, number]>) {
    state.inventory[resource] = amount;
    state.inventoryStacks[resource] = [amount];
  }
  state.unlockedItemIds = [...new Set([...state.unlockedItemIds, 'workbench', ...set('wood').parts, ...set('stone').parts])];
  return state;
}

async function load(page: Page, state: GameState, view = 'first-person'): Promise<void> {
  // The way people play: the compass and crosshair belong to first person.
  await page.addInitScript((mode) => localStorage.setItem('elaris.testViewMode', mode), view);
  await openApp(page);
  await replaceSavedState(page, state);
  await reloadApp(page);
  await expectSavedState(page, (saved) => (saved as unknown as GameState).player.level === state.player.level, 'the fixture was rejected');
}

const saved = (state: unknown) => state as GameState;

test('a tracked hunt pays for the metal lesson, which upgrades a wall', async ({ page }, info) => {
  test.setTimeout(100_000);
  const state = builder(14, [-3, 0], { clockwork: 1, 'iron-ingot': 40, stone: 60, wood: 60 });
  const site = liveAreaSites(state).find((candidate) => candidate.kind !== 'warden-vault')!;
  const [tileX, tileY] = [site.anchorTileX, site.anchorTileY + 9];
  state.player.x = tileX * 16 + 8; state.player.y = tileY * 16 + 8;
  state.resourceNodes = state.resourceNodes.filter((node) => Math.hypot(node.x - state.player.x, node.y - state.player.y) > 120);
  state.buildings = [{ id: 'bench', definitionId: 'workbench', tileX: tileX - 2, tileY },
    ...[-1, 0, 1].map((dx) => ({ id: `wall${dx}`, definitionId: 'stone-wall' as const, tileX: tileX + dx, tileY: tileY - 3, boundaryEdge: 'north' as const }))];
  state.tools = [{ instanceId: 'sword', definitionId: 'iron-sword', durability: 230, maxDurability: 230, powerRank: 0, speedRank: 0, durabilityRank: 0 }];
  state.equippedToolId = 'sword';
  // The ruin's own Breaker, worn down and in reach. It keeps its first blow for later.
  state.raiders = [{ id: 'breaker', kindId: 'breaker', x: state.player.x, y: state.player.y - 18, hp: 6, maxHp: 90, level: 1,
    targetBuildingId: null, nextAttackTick: state.tick + 60_000, roaming: true, homeX: state.player.x, homeY: state.player.y - 18,
    siteId: site.id, encounter: 'regional' }];
  await load(page, state);

  // The card says what is missing and where to get it, and Track marks it.
  await openMenuTab(page, 'Blueprints');
  const lesson = page.locator('[data-material-lesson="metal"]:visible');
  await expect(lesson).toContainText('Metal construction · 1/2 Clockwork');
  await expect(lesson).toContainText('Hunt a Breaker at a ruin in Cinderpost (−3, 0) or Ironwatch (0, −3).');
  await expect(lesson.getByRole('button', { name: 'Learn for 2 Clockwork' })).toBeDisabled();
  await page.screenshot({ path: info.outputPath('lesson-card.png') });
  await lesson.getByRole('button', { name: 'Track Cinderpost' }).click();
  await expect(lesson.getByRole('button', { name: '◎ Tracking Cinderpost' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.locator('[data-compass-hunt-caption]')).toContainText('Breaker');
  await page.screenshot({ path: info.outputPath('tracked.png') });

  const action = page.locator('[data-action-button]');
  await expect(async () => {
    await action.click();
    await expectSavedState(page, (now) => saved(now).raiders.every((raider) => raider.id !== 'breaker'));
  }).toPass({ timeout: 40_000 });
  await page.screenshot({ path: info.outputPath('reward.png') });
  await expect(async () => {
    if (await action.isEnabled()) await action.click();
    await expectSavedState(page, (now) => now.inventory.clockwork === 2);
  }).toPass({ timeout: 40_000 });

  // The other ruin still has its Breaker, so the pip moves on to it.
  await expect(page.locator('[data-compass-hunt-caption]')).toHaveText(/Breaker · ruin · \d{2,} tiles/);

  await openMenuTab(page, 'Blueprints');
  await expect(lesson).toContainText('Metal construction · 2/2 Clockwork');
  await expect(lesson.locator('[data-track-hunt]')).toHaveCount(0);
  await lesson.getByRole('button', { name: 'Learn for 2 Clockwork' }).click();
  await expect(page.locator('[data-material-lesson="metal"]:visible')).toHaveCount(0);
  await expectSavedState(page, (now) => now.inventory.clockwork === 0 && set('metal').parts.every((part) => now.unlockedItemIds.includes(part)));

  await openMenuTab(page, 'Build');
  await page.getByRole('button', { name: 'Upgrade Mode', exact: true }).click();
  // The crosshair picks the part, so look down to the wall. A captured
  // mouse turns the view by moving; otherwise the view is dragged.
  const upgrade = page.locator('[data-upgrade-structure]');
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width * 0.6, height * 0.15);
  for (let step = 1; step <= 40 && !(await upgrade.isEnabled()); step += 1) {
    const captured = await page.evaluate(() => document.pointerLockElement !== null);
    if (!captured && step === 1) await page.mouse.down();
    await page.mouse.move(width * 0.6, height * (0.15 + step * 0.02));
    await page.waitForTimeout(120);
  }
  await page.mouse.up();
  await page.screenshot({ path: info.outputPath('upgrade-aim.png') });
  await expect(upgrade).toBeEnabled();
  // With the mouse captured, a left press is the Upgrade button.
  if (await page.evaluate(() => document.pointerLockElement !== null)) {
    await page.mouse.down();
    await page.mouse.up();
  } else await upgrade.click({ timeout: 10_000 });
  await expectSavedState(page, (now) => now.buildings.some((building) => building.definitionId === 'metal-wall'));
  await page.screenshot({ path: info.outputPath('upgraded.png') });
});

test('the same set is claimed free at its level, with no salvage and no bench', async ({ page }, info) => {
  test.setTimeout(60_000);
  const state = builder(18, [0, 1], { 'scrap-iron': 5 });
  state.pendingBlueprintGrantIds = [...set('metal').parts, 'bed'].filter((id) => !state.unlockedItemIds.includes(id));
  state.raiders = [];
  await load(page, state);
  await openMenuTab(page, 'Blueprints');
  const lesson = page.locator('[data-material-lesson="metal"]:visible');
  await expect(lesson).toContainText('Metal construction · Free');
  await page.screenshot({ path: info.outputPath('claim-free.png') });
  await lesson.getByRole('button', { name: 'Claim free' }).click();
  await expect(lesson).toHaveCount(0);
  await expectSavedState(page, (now) => set('metal').parts.every((part) => now.unlockedItemIds.includes(part)) && now.inventory['scrap-iron'] === 5);
  // An unrelated reward still waits for its own tap.
  await expectSavedState(page, (now) => !saved(now).pendingBlueprintGrantIds.includes('metal-wall'));
});

test('the Workbench panel, map, Codex and town page all point at the hunts', async ({ page, isMobile }, info) => {
  test.setTimeout(100_000);
  const state = builder(8, [1, 0], { lens: 1, 'scrap-iron': 3, stone: 40, wood: 40 });
  state.unlockedItemIds = state.unlockedItemIds.filter((id) => !set('stone').parts.includes(id as never));
  state.restoration.maraStage = 'rebuild';
  // Owned tools fill the Temper list, so the panel is as long as a real player's.
  state.tools = (['stone-axe', 'stone-pick', 'stone-sword'] as const).map((definitionId, index) => ({ instanceId: `tool-${index}`, definitionId,
    durability: 50, maxDurability: 50, powerRank: 0, speedRank: 0, durabilityRank: 0 }));
  state.raiders = [];
  const tileX = Math.floor(state.player.x / 16), tileY = Math.floor(state.player.y / 16);
  state.player.x = tileX * 16 + 8; state.player.y = tileY * 16 + 8;
  state.buildings = [{ id: 'floor-a', definitionId: 'wood-floor', tileX, tileY },
    { id: 'floor-b', definitionId: 'wood-floor', tileX: tileX + 1, tileY }, { id: 'bench', definitionId: 'workbench', tileX, tileY }];
  await load(page, state, 'overhead');

  await tapCanvasCenter(page);
  const panel = page.getByRole('dialog', { name: 'Facility actions' });
  await expect(panel).toBeVisible();
  const lesson = panel.locator('[data-material-lesson="stone"]');
  await expect(lesson).toContainText('1/2 Glass Lens');
  await lesson.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('workbench-lesson.png') });
  // Nothing in the panel is wider than the panel, and each button is a full touch target.
  expect(await panel.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  for (const button of await lesson.getByRole('button').all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(isMobile ? 40 : 32);
  }
  const upgradeHint = panel.locator('[data-track-hunt="1,0"]:visible').last();
  await upgradeHint.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('workbench-upgrade-hint.png') });
  await lesson.locator('[data-track-hunt="2,0"]').click();
  await expect(lesson.locator('[data-track-hunt="2,0"]')).toHaveAttribute('aria-pressed', 'true');
  // Close stays under the thumb however far the list is scrolled: the Menu button never covers it.
  for (const end of [true, false]) {
    await panel.evaluate((node, toEnd) => { node.scrollTop = toEnd ? node.scrollHeight : 0; }, end);
    expect(await panel.getByRole('button', { name: 'Close', exact: true }).evaluate((close) => {
      const box = close.getBoundingClientRect();
      return close.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
    }), end ? 'scrolled to the end' : 'at the top').toBe(true);
  }
  await panel.getByRole('button', { name: 'Close', exact: true }).click({ timeout: 5_000 });
  await expect(panel).toBeHidden();

  await page.getByRole('button', { name: 'Open full-screen map' }).click();
  const map = page.locator('.magic-map');
  await expect(map.getByRole('button', { name: '◎ Stalker' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('map-tracked.png') });
  await map.getByRole('button', { name: '◎ Stalker' }).click();
  await expect(map.locator('aside')).toContainText('◎ Tracking Stalkers.');
  await page.screenshot({ path: info.outputPath('map-region.png') });
  await map.getByRole('button', { name: 'Close large map' }).click();

  await openMenuTab(page, 'Codex');
  await page.getByLabel('Search Codex').fill('lens');
  const codex = page.getByRole('tabpanel', { name: 'Codex', exact: true });
  await expect(codex).toContainText('Stalker');
  await page.screenshot({ path: info.outputPath('codex.png') });

  await openMenuTab(page, 'Rebuild Elaris');
  const town = page.getByRole('tabpanel', { name: 'Rebuild Elaris', exact: true });
  await town.locator('[data-track-hunt="-2,-2"]:visible').scrollIntoViewIfNeeded();
  await expect(town.locator('[data-hunt-advice]:visible')).toContainText('Spitter');
  await page.screenshot({ path: info.outputPath('elarium-hint.png') });
});
