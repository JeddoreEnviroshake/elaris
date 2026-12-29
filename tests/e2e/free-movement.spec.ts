import { reloadApp } from './app';
import { expect, test, type Page } from '@playwright/test';
import { openAppInStarterGrove } from './gather';
import { readSavedState } from './save';

/**
 * Free movement: the overworld player walks at any angle, in the overhead
 * test view and in first person, the view players have. Positions come from the saved
 * snapshot, never the canvas, so these prove the walk reached the simulation.
 */

async function savedPosition(page: Page): Promise<{ x: number; y: number }> {
  await expect.poll(async () => (await readSavedState(page))?.player.x ?? null).not.toBe(null);
  return (await readSavedState(page))!.player;
}

/**
 * Hold keys, then wait for the snapshot to settle on where the walk ended. An
 * ordinary save trails its first change by two seconds, so one started earlier
 * can catch the player mid-stride: only a longer stillness is the walk's end.
 */
async function walk(page: Page, keys: string[], ms: number): Promise<{ dx: number; dy: number }> {
  const before = await savedPosition(page);
  for (const key of keys) await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  for (const key of keys) await page.keyboard.up(key);
  let after = before;
  await expect.poll(async () => {
    const next = (await readSavedState(page))!.player;
    const settled = next.x === after.x && next.y === after.y && (next.x !== before.x || next.y !== before.y);
    after = next;
    return settled;
  }, { timeout: 20_000, intervals: [2_500] }).toBe(true);
  return { dx: after.x - before.x, dy: after.y - before.y };
}

function angleBetween(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const cosine = (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y));
  return Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI;
}

/** Ground forward for a look yaw, the convention of screenToCameraWorldIntent. */
function forwardForYaw(yawDegrees: number): { x: number; y: number } {
  const yaw = yawDegrees * Math.PI / 180;
  return { x: -Math.sin(yaw), y: -Math.cos(yaw) };
}

/** The published default overhead yaw; `localBalance=1` pins it. */
const CAMERA_YAW_DEGREES = 20;

test('walks a diagonal in the overhead view', async ({ page }) => {
  await openAppInStarterGrove(page);
  const { dx, dy } = await walk(page, ['w', 'd'], 1_000);
  // A grid step moves along one axis only; a diagonal moves along both.
  expect(Math.abs(dx)).toBeGreaterThan(12);
  expect(Math.abs(dy)).toBeGreaterThan(12);
  // Screen up-right through the 20° camera lean.
  const up = forwardForYaw(CAMERA_YAW_DEGREES);
  const right = forwardForYaw(CAMERA_YAW_DEGREES - 90);
  const expected = { x: up.x + right.x, y: up.y + right.y };
  expect(angleBetween({ x: dx, y: dy }, expected)).toBeLessThan(12);
  // Whole pixels only: the save never holds a fraction.
  const player = await savedPosition(page);
  expect(Number.isInteger(player.x) && Number.isInteger(player.y)).toBe(true);
});

test('first person turns with the mouse and walks along the look direction', async ({ page }) => {
  test.setTimeout(120_000); // three loads and two settled walks
  await openAppInStarterGrove(page);
  // Players have no view switch: every world opens in first person, and the
  // built game only takes the overhead view from this key.
  await page.evaluate(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await reloadApp(page);
  await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'First person' })).toHaveCount(0);

  // First person opens looking down the overhead view's "up".
  const ahead = await walk(page, ['w'], 900);
  expect(angleBetween({ x: ahead.dx, y: ahead.dy }, forwardForYaw(CAMERA_YAW_DEGREES))).toBeLessThan(10);

  // A click on the world captures the mouse; moving it then turns the view with
  // no button held, at half the 0.3°/px of a finger drag. 600 px right is 90°.
  const viewport = page.viewportSize()!;
  const y = viewport.height / 2 - 40;
  await page.mouse.click(viewport.width / 2, y);
  await expect.poll(() => page.evaluate(() => document.pointerLockElement !== null)).toBe(true);
  await page.mouse.move(viewport.width / 2 + 600, y, { steps: 30 });

  const turned = await walk(page, ['w'], 900);
  expect(angleBetween({ x: turned.dx, y: turned.dy }, forwardForYaw(CAMERA_YAW_DEGREES - 90))).toBeLessThan(10);

  // First person survives a reload, and only the test key brings back overhead.
  await reloadApp(page);
  await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('elaris.testViewMode', 'overhead'));
  await reloadApp(page);
  await expect(page.locator('[data-first-person-crosshair]')).toBeHidden();
});
