import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * What a new mountain area's highland plan costs on first use, at THROTTLE×
 * CPU slowdown. Finds uncached mountain areas near the start, then times
 * `regionalHighlandPlan` and, when it exists, the longest single step of
 * `prepareRegionalHighlandPlanSteps`, which build-ahead uses to warm the cache.
 *
 * Run: THROTTLE=4 npx playwright test -c tests/perf/playwright.perf.config.ts highland-plan --project=phone-viewport
 */

const THROTTLE = Number(process.env.THROTTLE ?? 4);

test('highland plan cost', async ({ page }) => {
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  if (THROTTLE > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  }
  const report = await page.evaluate(async () => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const highlands = await import('/src/content/regionalHighlands.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    const seed: number = scene.state.seed;
    const mountains: Array<{ x: number; y: number; theme: string }> = [];
    for (let r = 1; r <= 12 && mountains.length < 10; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      if (Math.max(Math.abs(x), Math.abs(y)) !== r || mountains.length >= 10) continue;
      const area = areas.describeArea(seed, x, y);
      if (highlands.hasRegionalHighlands(area)) mountains.push(area);
    }
    const rows: string[] = [];
    // Alternate: even areas time the one-shot plan, odd areas the steps' longest step.
    mountains.forEach((area, i) => {
      if (i % 2 === 0 || !highlands.prepareRegionalHighlandPlanSteps) {
        const t = performance.now();
        const plan = highlands.regionalHighlandPlan(seed, area);
        rows.push(`${area.x},${area.y} one-shot ${(performance.now() - t).toFixed(1)} ms (${plan.plots.length} plots)`);
      } else {
        let longest = 0, steps = 0, total = 0;
        const it = highlands.prepareRegionalHighlandPlanSteps(seed, area);
        for (;;) {
          const t = performance.now(); const done = it.next().done; const ms = performance.now() - t;
          longest = Math.max(longest, ms); total += ms; steps += 1;
          if (done) break;
        }
        const t = performance.now(); highlands.regionalHighlandPlan(seed, area);
        rows.push(`${area.x},${area.y} steps: ${steps}, longest ${longest.toFixed(1)} ms, total ${total.toFixed(1)} ms; cached call after ${(performance.now() - t).toFixed(2)} ms`);
      }
    });
    return rows;
  });
  console.log(`HIGHLAND PLAN at ${THROTTLE}x\n${report.join('\n')}`);
});
