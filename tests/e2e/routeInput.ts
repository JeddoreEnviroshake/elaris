import { expect, type Page } from '@playwright/test';
import { supplyRunRoute } from '../../src/simulation/openingSupplyRun';
import type { GameState } from '../../src/simulation/state';

/**
 * Route long journeys with single-tile DOM input. Deliver each press/release
 * together so test-driver latency cannot turn a tap into a held repeat. The
 * separate d-pad browser tests exercise trusted mouse hit-testing as well.
 */
export async function stepDpad(page: Page, direction: 'up' | 'down' | 'left' | 'right'): Promise<void> {
  await page.locator(`[data-dpad-arrow="${direction}"]`).evaluate((arrow) => {
    const box = arrow.getBoundingClientRect();
    const clientX = box.x + box.width / 2;
    const clientY = box.y + box.height / 2;
    const zone = arrow.closest('[data-dpad-base]')!.parentElement!;
    if (document.elementFromPoint(clientX, clientY) !== zone) throw new Error('Movement pad is covered');
    const init = { pointerId: 901, pointerType: 'touch', bubbles: true, clientX, clientY, button: 0 };
    zone.dispatchEvent(new PointerEvent('pointerdown', init));
    zone.dispatchEvent(new PointerEvent('pointerup', init));
  });
}

async function coordinates(page: Page) {
  const text = await page.getByRole('button', { name: 'Open full-screen map', exact: true }).textContent();
  const match = text?.match(/X (\d+)\s*[,·]?\s*Y (\d+)/); expect(match).not.toBeNull();
  return { tileX: Number(match![1]), tileY: Number(match![2]) };
}

/** Drive ordinary one-tile input, using the visible minimap for every step. */
export async function walkTo(page: Page, model: GameState, target: { tileX: number; tileY: number }) {
  for (let step = 0; step < 220; step++) {
    const current = await coordinates(page);
    if (current.tileX === target.tileX && current.tileY === target.tileY) return;
    const route = supplyRunRoute({ ...model, player: { ...model.player, x: (current.tileX + .5) * 16, y: (current.tileY + .5) * 16 } }, target);
    expect(route).not.toBeNull(); const next = route![1]!;
    const direction = next.tileX < current.tileX ? 'left' : next.tileX > current.tileX ? 'right' : next.tileY < current.tileY ? 'up' : 'down';
    await stepDpad(page, direction);
    await expect.poll(() => coordinates(page), { timeout: 4000, intervals: [50, 100] }).toEqual(next);
    await page.waitForTimeout(200);
  }
  throw new Error('The visible walking route did not reach its destination');
}
