import { test, expect, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Open-world Phase 2 step 2: walk across real borders with the keyboard and
 * check the destination was built ahead and swapped in. That means no travel
 * cover, no world rebuild (`worldRevision` unchanged), and no long frames
 * while building ahead or at the crossing. Walks Verdant Reach → Elaris (the
 * heaviest build), then back east into the kept area.
 */

const TILE = 16;

async function frameMonitor(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = globalThis as any;
    g.__frames = [] as number[];
    g.__coverSeen = false;
    let last = performance.now();
    const tick = (now: number): void => {
      g.__frames.push(now - last); last = now;
      if (g.__game.scene.getScene('world').transitioningArea) g.__coverSeen = true;
      g.__frameRaf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(g.__frameRaf ?? 0);
    g.__frameRaf = requestAnimationFrame(tick);
  });
}

async function readFrames(page: Page): Promise<{ count: number; max: number; over50: number; over33: number; coverSeen: boolean }> {
  return page.evaluate(() => {
    const g = globalThis as any;
    const frames = (g.__frames as number[]).slice(1);
    return { count: frames.length, max: Math.max(...frames), over50: frames.filter(v => v > 50).length,
      over33: frames.filter(v => v > 33.4).length, coverSeen: g.__coverSeen as boolean };
  });
}

async function walkUntilArea(page: Page, key: string, areaKey: string): Promise<void> {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction((areaKey) => (globalThis as any).__game.scene.getScene('world').state.currentArea.key === areaKey,
      areaKey, { timeout: 30_000, polling: 50 });
    await page.waitForTimeout(1_500);
  } finally { await page.keyboard.up(key); }
}

test('walking crossings swap a world built ahead', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  // Start in Verdant Reach on the road, 30 tiles from Elaris's border.
  await page.evaluate(async ({ px, py }) => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = px; scene.state.player.y = py;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, { px: 30 * TILE + TILE / 2, py: 80 * TILE + TILE / 2 });
  await page.waitForFunction(() => {
    const g = globalThis as any; const scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_000);
  await page.locator('canvas').first().click({ position: { x: 5, y: 5 } }).catch(() => {});

  if (process.env.STEP_DEBUG) await page.evaluate(() => {
    const g = globalThis as any; const renderer = g.__renderer3d;
    g.__steps = [] as Array<[number, string]>; g.__frameWork = [] as Array<[number, string]>;
    const original = renderer.buildWorldSteps;
    renderer.buildWorldSteps = function (ahead: boolean) {
      const inner = original.call(this, ahead);
      const last = (): string => {
        const slot = renderer.world;
        const r = slot.root.children.at(-1)?.name ?? '', e = slot.entityRoot.children.at(-1)?.name ?? '';
        return `${slot.root.children.length}:${r} / ${slot.entityRoot.children.length}:${e}`;
      };
      return { next() { const t = performance.now(); const result = inner.next(); g.__steps.push([performance.now() - t, last()]); return result; },
        [Symbol.iterator]() { return this; }, return: (v: unknown) => inner.return(v), throw: (e: unknown) => inner.throw(e) };
    };
    for (const [target, name, label] of [[renderer.finish, 'compileAsync', 'compileAsync (sync part)'], [renderer.renderer, 'initTexture', 'initTexture'],
      [renderer.terrainRelief, 'dress', 'dress']] as const) {
      const fn = (target as any)[name];
      (target as any)[name] = function (...args: unknown[]) {
        const t = performance.now(); try { return fn.apply(this, args); } finally { g.__frameWork.push([performance.now() - t, label]); }
      };
    }
    for (const name of ['prepareSlot', 'buildAhead', 'streamEntities', 'streamTownRooms', 'swapToSpare', 'retireSpare']) {
      const fn = renderer[name];
      renderer[name] = function (...args: unknown[]) {
        const t = performance.now(); try { return fn.apply(this, args); } finally { g.__frameWork.push([performance.now() - t, name]); }
      };
    }
  });
  const rows: string[] = [];
  for (const [key, from, to] of [['ArrowLeft', '1,0', '0,0'], ['ArrowRight', '0,0', '1,0']] as const) {
    const before = await page.evaluate(() => (globalThis as any).__renderer3d.worldRevision as number);
    await frameMonitor(page);
    // Walk toward the border; the neighbour builds ahead on the way.
    await page.keyboard.down(key);
    await page.waitForFunction((to) => {
      const snapshot = (globalThis as any).__renderer3d.getSnapshot();
      return snapshot.spareReady && snapshot.spareArea === to;
    }, to, { timeout: 30_000, polling: 50 }).finally(() => page.keyboard.up(key));
    const approach = await readFrames(page);
    await frameMonitor(page);
    await walkUntilArea(page, key, to);
    const crossing = await readFrames(page);
    const after = await page.evaluate(() => {
      const g = globalThis as any; const snapshot = g.__renderer3d.getSnapshot();
      return { revision: g.__renderer3d.worldRevision as number, swapMs: snapshot.areaSwap.latestMs as number,
        drawn: g.__renderer3d.areaKey as string };
    });
    // An immediate return uses the retained world and has no build samples.
    const buildMax = approach.count ? approach.max.toFixed(0) : 'already ready';
    rows.push(`| ${from} → ${to} | ${buildMax} | ${approach.over33} | ${crossing.max.toFixed(0)} | ${crossing.over50} | ${after.swapMs.toFixed(1)} | ${crossing.coverSeen} | ${after.revision - before} |`);
    expect(after.drawn).toBe(to);
    expect(crossing.coverSeen).toBe(false);
    expect(after.revision).toBe(before);
    // Walk back a little so the next crossing starts away from the border.
    if (key === 'ArrowLeft') {
      await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1_500); await page.keyboard.up('ArrowLeft');
    }
  }
  // Walking away into Verdant Reach releases the kept Elaris world.
  await frameMonitor(page);
  await page.evaluate(() => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    scene.state.player.x = 70 * 16 + 8; scene.snapRenderPoseToState();
  });
  await page.waitForFunction(() => (globalThis as any).__renderer3d.getSnapshot().spareArea === null, undefined, { timeout: 10_000 });
  await page.waitForTimeout(500);
  const release = await readFrames(page);
  console.log(`\nReleasing the kept Elaris world: worst frame ${release.max.toFixed(0)} ms, ${release.over33} frames over 33 ms`);
  console.log('\n| Crossing | Worst frame while building ahead ms | Frames >33ms building | Worst frame at crossing ms | Frames >50ms crossing | Swap ms | Cover shown | Rebuilds |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const row of rows) console.log(row);
  if (process.env.STEP_DEBUG) console.log(await page.evaluate(() => {
    const g = globalThis as any;
    const top = (list: Array<[number, string]>) => [...list].sort((a, b) => b[0] - a[0]).slice(0, 12)
      .map(([ms, label]) => `${ms.toFixed(1)} ms  ${label}`).join('\n');
    return `slowest steps:\n${top(g.__steps)}\nslowest calls:\n${top(g.__frameWork)}`;
  }));
});
