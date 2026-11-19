import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from './app';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { createOpeningChapter } from '../../src/content/onboarding';
import { enterWorldArea } from '../../src/simulation/areas';
import { enterTemple } from '../../src/simulation/temples';
import { templeDefinition } from '../../src/content/temples';

const player = (page: Page) => page.evaluate(() => ({ ...(globalThis as any).__game.scene.getScene('world').state.player }));
async function setup(page: Page, x: number, y: number) {
  const state = createInitialState(731); state.onboarding = createOpeningChapter(731, true);
  enterWorldArea(state, 3, 3);
  const door = templeDefinition('earth').door;
  state.player.x = (door.tileX + .5) * 16; state.player.y = (door.tileY + .5) * 16;
  expect(enterTemple(state, 'earth').ok).toBe(true);
  state.player.x = x * 16; state.player.y = y * 16;
  await page.evaluate(async (fixture: GameState) => {
    Object.assign((globalThis as any).__game.scene.getScene('world').state, fixture);
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.setRequested('first-person');
  }, state);
  await page.waitForTimeout(300);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const { firstPersonView } = await import(/* @vite-ignore */ path);
    firstPersonView.look.yawDegrees = 0; firstPersonView.look.pitchDegrees = -12;
  });
  const reward = page.getByTestId('quest-complete-banner');
  if (await reward.isVisible()) { await reward.click(); await expect(reward).toBeHidden(); }
}
async function walkX(page: Page, target: number, direction: 'left' | 'right') {
  const key = direction === 'left' ? 'a' : 'd'; await page.keyboard.down(key);
  try {
    await page.waitForFunction(({ target, direction }) => {
      const x = (globalThis as any).__game.scene.getScene('world').state.player.x / 16;
      return direction === 'left' ? x <= target : x >= target;
    }, { target, direction }, { timeout: 12000, polling: 'raf' });
  } finally { await page.keyboard.up(key); }
}

test('Earth gallery climbing, safe recovery, bidirectional jumping and elevated reload', async ({ page, isMobile }, info) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  await setup(page, 70.5, 91.5); await walkX(page, 63.5, 'left');
  expect((await player(page)).elevation).toBe(2200);
  await expect(page.locator('[data-temple-objective]')).toContainText('The Broken Gallery');
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const view = (await import(/* @vite-ignore */ path)).firstPersonView;
    view.look.yawDegrees = 90; view.look.pitchDegrees = -30;
  });
  await page.waitForTimeout(100);
  await page.screenshot({ path: info.outputPath('gallery-first-person.png') });
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.look.yawDegrees = 0;
  });
  await page.keyboard.down('a');
  await expect.poll(async () => (await player(page)).elevation).toBeLessThan(1900);
  await page.keyboard.up('a');
  await expect.poll(async () => (await player(page)).elevation).toBe(2200);
  expect((await player(page)).x / 16).toBeGreaterThanOrEqual(63);
  if (isMobile) await page.getByRole('button', { name: 'Jump', exact: true }).tap();
  else await page.keyboard.press('Space');
  await walkX(page, 61, 'left');
  await expect.poll(async () => (await player(page)).elevation).toBe(2200);
  await page.keyboard.press('Space'); await walkX(page, 64, 'right');
  await expect.poll(async () => (await player(page)).elevation).toBe(2200);
  await page.evaluate(async () => { await (globalThis as any).__controller.flush(); });
  await reloadApp(page, 45000); await waitForDebugHandles(page);
  expect((await player(page)).elevation).toBe(2200);
  expect((await player(page)).x / 16).toBeGreaterThan(63);
  expect(errors).toEqual([]);
});

test('hub stairs and passage underneath use the same platform', async ({ page }, info) => {
  test.setTimeout(90000);
  await openApp(page, '', 45000); await waitForDebugHandles(page);
  await setup(page, 86.5, 94.5); await page.keyboard.down('w');
  try { await expect.poll(async () => (await player(page)).elevation).toBe(2200); }
  finally { await page.keyboard.up('w'); }
  await page.screenshot({ path: info.outputPath('hub-stair-first-person.png') });
  await setup(page, 86.5, 88.5); await page.keyboard.press('Space');
  await page.waitForTimeout(450);
  expect((await player(page)).elevation ?? 0).toBeLessThanOrEqual(250);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    (await import(/* @vite-ignore */ path)).firstPersonView.setRequested('overhead');
  });
  await page.waitForTimeout(250);
  await page.screenshot({ path: info.outputPath('hub-underpass-overhead.png') });
  expect((await player(page)).elevation ?? 0).toBe(0);
});
