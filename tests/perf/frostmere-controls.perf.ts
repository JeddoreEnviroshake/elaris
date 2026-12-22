import { test, expect } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

// Short route controls for future shared terrain changes. Use an isolated Playwright profile.
test('Frostmere established area controls', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d&frames=1', 60000);
  await waitForDebugHandles(page);
  await expect(page.locator('canvas[data-frame-graph]')).toBeVisible();
  const mountain = await page.evaluate(async () => {
    const { describeArea } = await import('/src/simulation/areas.ts' as string);
    const { hasRegionalHighlands } = await import('/src/content/regionalHighlands.ts' as string);
    const seed = (globalThis as any).__game.scene.getScene('world').state.seed;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const area = describeArea(seed, x, y);
      if (hasRegionalHighlands(area)) return { x, y };
    }
    throw new Error('No highland control');
  });
  const cdp = await page.context().newCDPSession(page);
  for (const point of [
    { x: 0, y: 0, tx: 54, ty: 85, key: 'KeyD' },
    { x: 1, y: 0, tx: 80, ty: 80, key: 'KeyD' },
    { x: 0, y: -1, tx: 62, ty: 135, key: 'KeyW' },
    { ...mountain, tx: 80, ty: 80, key: 'KeyW' },
  ]) {
    await page.evaluate(async p => {
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      const scene = (globalThis as any).__game.scene.getScene('world');
      const s = scene.state;
      if (s.currentArea.x !== p.x || s.currentArea.y !== p.y) enterWorldArea(s, p.x, p.y);
      s.player.x = p.tx * 16;
      s.player.y = p.ty * 16;
      scene.snapRenderPoseToState();
      scene.beginAreaTransition();
    }, point);
    await page.waitForFunction(() => {
      const g = globalThis as any, scene = g.__game.scene.getScene('world');
      return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
    }, undefined, { timeout: 30000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.waitForTimeout(2000);
    await page.keyboard.down('Shift');
    await page.keyboard.down(point.key);
    const stats = await page.evaluate(async () => {
      const start = performance.now(), frames: number[] = [];
      let last = 0;
      while (performance.now() - start < 4000) {
        const time = await new Promise<number>(resolve => requestAnimationFrame(resolve));
        if (last) frames.push(time - last);
        last = time;
      }
      frames.sort((a, b) => a - b);
      const s = (globalThis as any).__game.scene.getScene('world').state;
      return { seed: s.seed, area: s.currentArea.key, end: [s.player.x / 16, s.player.y / 16],
        p95: frames[Math.floor(frames.length * .95)], max: frames.at(-1) };
    });
    await page.keyboard.up(point.key);
    await page.keyboard.up('Shift');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(stats);
    await page.screenshot({ path: info.outputPath(stats.area + '.png'), scale: 'css' });
  }
});
