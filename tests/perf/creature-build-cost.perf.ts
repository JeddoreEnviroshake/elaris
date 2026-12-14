import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * What one streamed creature costs to build, per species: the sculpted rig
 * (createCreatureRig), and the canvas level plate the renderer adds to it.
 * THROTTLE=n slows the CPU as walking-saves.perf.ts does.
 */
const THROTTLE = Number(process.env.THROTTLE ?? 1);

test('creature build cost', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-viewport');
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  if (THROTTLE > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const result = await page.evaluate(async () => {
    const rigs = await import('/src/three/characterRigs.ts' as string);
    const renderer = (globalThis as any).__renderer3d;
    const species = ['tuftle', 'craghopper', 'glade-stag', 'snarlfox', 'masonmole', 'slingtail', 'bulwark-boar', 'quillfinch', 'mistmoth'];
    const median = (fn: () => void): number => {
      const times: number[] = [];
      for (let i = 0; i < 7; i++) { const t = performance.now(); fn(); times.push(performance.now() - t); }
      times.sort((a, b) => a - b); return +times[3]!.toFixed(1);
    };
    const out: Record<string, number> = {};
    for (const id of species) out[id] = median(() => rigs.createCreatureRig(id));
    out['level plate'] = median(() => renderer.createLevelPlate(3));
    return out;
  });
  console.log(JSON.stringify({ throttle: THROTTLE, ms: result }));
});
