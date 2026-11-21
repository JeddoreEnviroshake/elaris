import fs from 'node:fs';
import path from 'node:path';
import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Open-world Phase 2 probe: a CPU profile of one first-visit area change
 * (Elaris → Sylvaren), summarised as the top functions by self time.
 */
test('first visit profile', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openApp(page, ['render=3d', process.env.PERF_QUERY].filter(Boolean).join('&'));
  await waitForDebugHandles(page);
  await page.waitForTimeout(3_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
  await page.evaluate(async () => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const areas = await import('/src/simulation/areas.ts' as string);
    areas.enterWorldArea(scene.state, 2, 0);
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
    await new Promise<void>((resolve) => { const poll = () => (!scene.transitioningArea ? resolve() : setTimeout(poll, 20)); poll(); });
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  });
  const { profile } = await cdp.send('Profiler.stop') as any;
  const total = new Map<string, number>();
  const byFile = new Map<string, number>();
  const interval = (profile.endTime - profile.startTime) / profile.samples.length / 1000;
  const hits = new Map<number, number>();
  for (const id of profile.samples) hits.set(id, (hits.get(id) ?? 0) + 1);
  for (const node of profile.nodes) {
    const ms = (hits.get(node.id) ?? 0) * interval;
    if (!ms) continue;
    const frame = node.callFrame;
    const file = (frame.url as string).split('/').pop()?.split('?')[0] || '(native)';
    const key = `${frame.functionName || '(anonymous)'} @ ${file}:${frame.lineNumber + 1}`;
    total.set(key, (total.get(key) ?? 0) + ms);
    byFile.set(file, (byFile.get(file) ?? 0) + ms);
  }
  const top = [...total.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
  const files = [...byFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
  const out = path.join(process.cwd(), 'tmp', 'perf');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'first-visit-profile.cpuprofile'), JSON.stringify(profile));
  console.log('\nTop self time (ms):');
  for (const [key, ms] of top) console.log(`${ms.toFixed(0).padStart(6)}  ${key}`);
  console.log('\nBy file (ms):');
  for (const [file, ms] of files) console.log(`${ms.toFixed(0).padStart(6)}  ${file}`);
});
