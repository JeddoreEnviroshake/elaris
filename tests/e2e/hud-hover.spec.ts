import { expect, test } from '@playwright/test';
import type { GameState } from '../../src/simulation/state';
import type { Camera, WebGLRenderer } from 'three';
import { openApp, waitForDebugHandles } from './app';

type Debug = { __game: { scene: { getScene(key: string): {
  state: GameState; get3DPresentationState(): { target: { kind: string; id: string } | null };
} } }; __renderer3d: { camera: Camera; renderer: WebGLRenderer } };

test('raider details appear only while hovered, without the proximity banner', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem('elaris.adminViewMode', 'overhead'));
  await openApp(page, 'render=3d', 60_000); await waitForDebugHandles(page);
  const pointer = await page.evaluate(async () => {
    const d = globalThis as unknown as Debug, s = d.__game.scene.getScene('world').state;
    const x = s.player.x + 12, y = s.player.y + 4;
    s.raiders = [{ id: 'hover-raider', kindId: 'scavenger', level: 1, x, y, homeX: x, homeY: y,
      hp: 100, maxHp: 100, roaming: true, targetBuildingId: null, nextAttackTick: 999999 }];
    const path = '/node_modules/three/build/three.module.js';
    const { Vector3 } = await import(path);
    const point = new Vector3(x / 16, 0, y / 16).project(d.__renderer3d.camera);
    const rect = d.__renderer3d.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (point.x + 1) / 2 * rect.width, y: rect.top + (1 - point.y) / 2 * rect.height };
  });
  await expect(page.locator('[data-target-hint]')).not.toContainText('closing in');
  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').get3DPresentationState().target?.id)).toBe('hover-raider');
  await expect(page.locator('[data-target-hint]')).toBeHidden();
  await page.evaluate(() => {
    const raider=(globalThis as unknown as Debug).__game.scene.getScene('world').state.raiders.find(r=>r.id==='hover-raider')!;
    raider.x+=160;raider.homeX=raider.x;
  });
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').get3DPresentationState().target?.id)).not.toBe('hover-raider');
  await page.mouse.move(1, 1);
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Debug).__game.scene.getScene('world').get3DPresentationState().target?.id)).not.toBe('hover-raider');
});
