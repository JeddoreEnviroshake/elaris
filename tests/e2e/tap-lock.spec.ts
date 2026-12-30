import { expect, test, type Page } from '@playwright/test';
import { openApp, setViewMode, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

type Scene = { state: GameState; tapLock: { kind: string; id: string } | null; refreshHudNow(): void };
type Projector = (x: number, y: number, h: number) => { x: number; y: number } | null;
type Debug = { __game: { scene: { getScene(key: string): Scene } }; __renderer3d: { projectToClient: Projector } };

const scene = (page: Page) => page.evaluate(() => {
  const s = (globalThis as unknown as Debug).__game.scene.getScene('world');
  return { lock: s.tapLock, arrows: s.state.playerArrowFlight?.arrows ?? [] };
});

/** First person: a still tap on a creature locks it, a Bolt carries the lock, a tap on sky lets go. */
test('first-person tap locks a creature and the Bolt follows it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openApp(page, 'render=3d', 60_000);
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const path = '/src/three/firstPersonView.ts';
    const { firstPersonView } = await import(path);
    firstPersonView.look.pitchDegrees = 0;
    const s = (globalThis as unknown as Debug).__game.scene.getScene('world'), state = s.state;
    state.raiders = []; state.resourceNodes = []; state.groundDrops = [];
    state.player.mana = 10; state.player.maxMana = 10; state.unlockedMagic = ['lightning'];
    state.equippedToolId = null; state.actionCooldownUntilTick = 0;
    // One stag in each direction, three tiles out, so one is in view whatever the yaw.
    state.wildCreatures = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy], index) => {
      const x = state.player.x + dx! * 48, y = state.player.y + dy! * 48;
      return { id: `lock-${index}`, speciesId: 'glade-stag', x, y, hp: 46, maxHp: 46, homeX: x, homeY: y,
        aggroUntilTick: 0, nextAttackTick: 0, fleeUntilTick: 0, captureBonusBps: 0, encounterCooldownUntilTick: 0, level: 1,
        // Grazing holds each one still between being found on screen and being tapped.
        eatingUntilTick: state.tick + 3_600 };
    });
    s.refreshHudNow();
  });
  await setViewMode(page, 'first-person');
  const target = await page.waitForFunction(() => {
    const debug = globalThis as unknown as Debug;
    const state = debug.__game.scene.getScene('world').state;
    for (const creature of state.wildCreatures) {
      const point = debug.__renderer3d.projectToClient(creature.x, creature.y, .6);
      if (point && point.x > 200 && point.x < 1080 && point.y > 150 && point.y < 650) return { id: creature.id, ...point };
    }
    return null;
  }).then(found => found.jsonValue());
  await page.mouse.click(target!.x, target!.y);
  await expect.poll(async () => (await scene(page)).lock).toEqual({ kind: 'creature', id: target!.id });
  await expect(page.getByText('Locked on', { exact: false })).toBeVisible();

  // That click also captured the mouse for looking around. Holding Alt frees the
  // cursor again, for the HUD and for taps on the world.
  const captured = () => page.evaluate(() => document.pointerLockElement !== null);
  await expect.poll(captured).toBe(true);
  await page.keyboard.down('Alt');
  await expect.poll(captured).toBe(false);
  await page.getByRole('button', { name: 'Cast Bolt' }).click();
  await expect.poll(async () => (await scene(page)).arrows[0]?.homing ?? null).toEqual({ kind: 'creature', id: target!.id });

  await page.mouse.click(640, 60); // sky
  await expect.poll(async () => (await scene(page)).lock).toBeNull();
  await page.keyboard.up('Alt');
  expect(errors).toEqual([]);
  await page.screenshot({ path: 'output/tap-lock.png' });
});
