import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import { createInitialState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { describeArea, enterWorldArea } from '../../src/simulation/areas';
import { wildernessBluffs } from '../../src/content/wildernessLandforms';
import { terrainAt, terrainCapabilities } from '../../src/simulation/landscape';

const seed = 731;
async function look(page: Page, mode: 'overhead' | 'first-person', yaw = 0, pitch = -15) {
  await page.evaluate(async ({ mode, yaw, pitch }) => {
    const path = '/src/three/firstPersonView.ts', view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.setRequested(mode); await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch;
  }, { mode, yaw, pitch });
}
async function setup(page: Page, x: number, y: number, px: number, py: number) {
  const state = createInitialState(seed); state.onboarding = createOpeningChapter(seed, true); enterWorldArea(state, x, y);
  state.player.x = Math.round(px * 16); state.player.y = Math.round(py * 16);
  state.raiders = []; state.wildCreatures = []; state.gameBalance.defense.roamersPerArea = 0; state.gameBalance.outlands.sitesPerArea = 0;
  await page.evaluate(fixture => {
    const scene = (globalThis as any).__game.scene.getScene('world'); Object.assign(scene.state, fixture);
    scene.gridMovement.lastSafe = null; scene.gridMovement.grounded = true;
  }, state);
  await page.waitForFunction(key => (globalThis as any).__renderer3d.areaKey === key && !(globalThis as any).__renderer3d.areaPreparing, `${x},${y}`, { timeout: 45000 });
  const banner = page.getByTestId('quest-complete-banner'); if (await banner.isVisible()) await banner.click();
  await expect(banner).toBeHidden();
  await look(page, 'first-person');
}

test('wilderness bluffs climb and rivers, hills, banks and maps render across the world', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error' && /VALIDATE_STATUS|shader error/i.test(msg.text())) errors.push(msg.text()); });
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  const regions = [];
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
    const area = describeArea(seed, x, y); if (area.theme === 'mountain' && wildernessBluffs(seed, area).length) regions.push(area);
  }
  const mountain = regions[0]!, bluff = wildernessBluffs(seed, mountain)[0]!;
  await setup(page, mountain.x, mountain.y, bluff.x + 15, bluff.y + bluff.h + bluff.rise / 550 + 1);
  const topY = bluff.y + (bluff.tiers === 3 ? 11 : 8);
  await page.keyboard.down('w');
  try { await page.waitForFunction(target => (globalThis as any).__game.scene.getScene('world').state.player.y <= target * 16, topY, { timeout: 20000 }); }
  finally { await page.keyboard.up('w'); }
  await expect.poll(() => page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation)).toBe(bluff.rise * bluff.tiers);
  await look(page, 'overhead'); await page.screenshot({ path: info.outputPath('wilderness-highland-bluffs.png') });
  const riverArea = describeArea(seed, 0, 1);
  const bankX = Array.from({ length: 138 }, (_, i) => i + 10).find(x => terrainAt(seed, riverArea, x, 85) === 'ground'
    && terrainCapabilities(terrainAt(seed, riverArea, x - 1, 85)).boatable)!;
  expect(bankX).toBeDefined(); await setup(page, 0, 1, bankX + .75, 85.5);
  await look(page, 'first-person', 90, -12); await page.screenshot({ path: info.outputPath('wilderness-river-valley.png') });
  const water = await page.evaluate(() => (globalThis as any).__renderer3d.worldRoot.getObjectByName('wilderness.water-surface')?.geometry.getAttribute('position').count);
  expect(water).toBeGreaterThan(1000);
  await setup(page, 1, 1, 74, 85);
  await look(page, 'overhead'); await page.screenshot({ path: info.outputPath('wilderness-rolling-country.png') });
  await page.getByRole('button', { name: 'Open full-screen map', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The Lands of Elaris' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('wilderness-atlas.png') });
  await page.getByRole('button', { name: 'Close large map', exact: true }).click();
  expect(errors).toEqual([]);
});

test('rolling terrain crosses into the real neighbouring wilderness without a height reset or missing water mesh', async ({ page }) => {
  test.setTimeout(120000); await openApp(page, '', 45000); await waitForDebugHandles(page);
  const left = describeArea(seed, 1, 1), right = describeArea(seed, 2, 1);
  const y = Array.from({ length: 12 }, (_, i) => 20 + i * 10).find(z =>
    [155, 156, 157, 158, 159].every(x => terrainCapabilities(terrainAt(seed, left, x, z)).walkable)
      && [0, 1, 2, 3, 4, 5].every(x => terrainCapabilities(terrainAt(seed, right, x, z)).walkable))!;
  expect(y).toBeDefined(); await setup(page, 1, 1, 156, y);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.spare?.ready, undefined, { timeout: 45000 });
  await page.keyboard.down('d');
  try { await page.waitForFunction(() => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === '2,1', undefined, { timeout: 15000 }); }
  finally { await page.keyboard.up('d'); }
  await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.areaKey)).toBe('2,1');
  expect(await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.player.elevation ?? 0)).toBe(0);
  expect(await page.evaluate(() => !!(globalThis as any).__renderer3d.worldRoot.getObjectByName('wilderness.water-surface'))).toBe(true);
});
