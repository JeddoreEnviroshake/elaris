import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from './app';
import type { GameState } from '../../src/simulation/state';

declare global {
  interface Window {
    __nightRaidState?: GameState;
  }
}

for (const phone of [false, true]) {
  test(`ground warnings and emergence render on ${phone ? 'phone' : 'desktop'}`, async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    if (phone) await page.setViewportSize({ width: 390, height: 844 });
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await openApp(page, 'render=3d', 45_000); await waitForDebugHandles(page);
    await page.evaluate(async () => {
      const raidsPath = '/src/simulation/raids.ts';
      const { advanceRaid } = await import(raidsPath);
      const scene = (globalThis as any).__game.scene.getScene('world');
      const state = scene.state as GameState;
      state.onboarding.firstThreat!.mode = 'ordinary';
      state.player.level = 8; state.restoration.fallenAtTick = 1;
      state.claimedQuestRewardIds.push('level-5'); state.completedQuestIds.push('level-5');
      state.player.x = 60.5 * 16; state.player.y = 85.5 * 16;
      state.wildCreatures = []; state.raiders = []; state.raidEmergences = [];
      state.raidCycleIndex = null; state.buildings = []; state.resourceNodes = [];
      const raid = state.gameBalance.raid;
      state.tick = (raid.safePhaseSeconds * 2 + raid.dangerPhaseSecondsByThreat.fog + raid.spawnDelaySeconds) * 60;
      advanceRaid(state);
      // Hold the warning long enough to inspect both viewport sizes reliably.
      for (const entry of state.raidEmergences!) { entry.warningAtTick = state.tick; entry.emergesAtTick = state.tick + 600; }
      // Known outdoor road positions keep visual QA clear of distant roofs.
      state.raidEmergences![0]!.x = 50.5 * 16; state.raidEmergences![0]!.y = 85.5 * 16;
      state.raidEmergences![1]!.x = 50.5 * 16; state.raidEmergences![1]!.y = 83.5 * 16;
      const first = state.raidEmergences![0]!;
      state.player.x = first.x + 4 * 16; state.player.y = first.y;
      state.player.hp = state.player.maxHp = 10_000;
      window.__nightRaidState = state;
    });
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.raidEmergenceArt.root.children.length), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect(page.locator('[data-survival-timer]')).toHaveText(/NIGHT RAID/);
    await page.screenshot({ path: testInfo.outputPath('ground-warnings.png') });
    await page.evaluate(async () => { const path = '/src/three/firstPersonView.ts'; const { firstPersonView } = await import(path); firstPersonView.setRequested('first-person'); });
    await expect(page.locator('[data-first-person-crosshair]')).toBeVisible();
    await page.evaluate(async () => {
      const path = '/src/three/firstPersonView.ts'; const { firstPersonView } = await import(path);
      firstPersonView.look.yawDegrees = 90; firstPersonView.look.pitchDegrees = -15;
    });
    await page.screenshot({ path: testInfo.outputPath('first-person-warning.png') });
    await page.evaluate(async () => { const path = '/src/three/firstPersonView.ts'; const { firstPersonView } = await import(path); firstPersonView.setRequested('overhead'); });
    const expected = await page.evaluate(async () => {
      const raidsPath = '/src/simulation/raids.ts'; const { advanceRaid } = await import(raidsPath);
      const state = window.__nightRaidState!;
      const total = state.raidEmergences!.length;
      const due = state.tick + 1;
      state.raidEmergences!.forEach((entry, i) => { entry.emergesAtTick = i < 2 ? due : due + 600; });
      state.tick = due; advanceRaid(state);
      return { total, alive: state.raiders.length, pending: state.raidEmergences!.length };
    });
    expect(expected.alive).toBe(2); expect(expected.pending).toBe(expected.total - 2);
    await expect.poll(() => page.evaluate(() => (globalThis as any).__renderer3d.getSnapshot().raiderRigs), { timeout: 30_000 }).toBe(2);
    await page.screenshot({ path: testInfo.outputPath('emerged-raiders.png') });
    expect(errors).toEqual([]);
  });
}
