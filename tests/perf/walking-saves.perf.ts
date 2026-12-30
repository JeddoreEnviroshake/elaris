import { test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Stutter while walking: what an ordinary autosave costs the main thread.
 * Walking marks the save dirty every step, so a save fires on the debounce
 * for as long as the player moves. This walks back and forth for WALK_MS,
 * times each save's synchronous snapshot and its whole write, and compares
 * the worst frames inside save windows with the worst frames outside them.
 *
 * VISITS=n first visits n neighbouring areas so `visitedAreas` holds the
 * snapshots a seasoned save carries (each one is written on every save).
 *
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts walking-saves
 */

const WALK_MS = Number(process.env.WALK_MS ?? 30_000);
const VISITS = Number(process.env.VISITS ?? 8);
/** Chrome CPU slowdown, to approximate a phone's main thread (e.g. THROTTLE=6). */
const THROTTLE = Number(process.env.THROTTLE ?? 1);
/** first-person (the game's only view) or overhead (the old test fixture). */
const VIEW = process.env.VIEW ?? 'first-person';
/** TRACE=1 records a Chrome trace of the walk to tmp/perf/walking-trace-<project>.json (analyze with walking-trace-analyze.mjs). */
const TRACE = process.env.TRACE === '1';
/** STREAM_DEBUG=1 times each entity-stream step and the 3D frame around it. */
const STREAM_DEBUG = process.env.STREAM_DEBUG === '1';
/** SPRINT=1 toggles sprint on before walking (fast movement streams the world hardest). */
const SPRINT = process.env.SPRINT === '1';
/** TURN=1 holds a turn key during alternate legs, sweeping new scenery into view. */
const TURN = process.env.TURN === '1';

async function instrument(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = globalThis as any;
    const controller = g.__controller;
    g.__frames = [] as Array<[number, number]>;
    g.__frameTags = [] as string[];
    const scene = g.__game.scene.getScene('world');
    let lastCell = '';
    // Shader programs first compiled during the walk, with the objects drawing them.
    g.__newPrograms = [] as Array<{ atS: number; name: string; key: string; users: string[] }>;
    const programs = g.__renderer3d.renderer.info.programs as any[];
    const known = new Set(programs);
    g.__softKeysAtStart = programs.map((p: any) => String(p.cacheKey)).filter((k: string) => k.includes('soft-joints-v1:z'));
    const walkStart = performance.now();
    const usersOf = (program: any): string[] => {
      const users: string[] = [];
      const r = g.__renderer3d;
      for (const scene of [r.scene, r.firstPersonHands?.scene].filter(Boolean)) scene.traverse((object: any) => {
        for (const material of [object.material, object.customDepthMaterial, object.customDistanceMaterial].flat()) {
          const props = material && g.__renderer3d.renderer.properties.get(material);
          if (props?.currentProgram === program && users.length < 6) {
            const path: string[] = [];
            for (let o = object; o && path.length < 4; o = o.parent) if (o.name) path.push(o.name);
            users.push(`${object.type}:${path.join('<') || '(unnamed)'} [${material.type}${material.name ? ' ' + material.name : ''}]`);
          }
        }
      });
      return users;
    };
    g.__saves = [] as Array<{ kind: string; start: number; end: number; snapshotMs: number; writeSyncMs: number }>;
    let last = performance.now();
    const tick = (now: number): void => {
      // Long frames become user-timing measures, so a trace can find them.
      if (now - last > 40) performance.measure('hitch', { start: last, end: now });
      g.__frames.push([now, now - last]); last = now;
      // What else happened by this frame: an 8-tile cell change (entity
      // re-stream) or a streamed sync still in progress.
      const p = scene.state.player;
      const cell = `${Math.floor(p.x / 128)},${Math.floor(p.y / 128)}`;
      const tags = [cell !== lastCell ? 'cell' : '', g.__renderer3d.world?.entitySync ? 'sync' : ''].filter(Boolean).join('+');
      for (const program of programs) if (!known.has(program)) {
        known.add(program);
        // What separates it from the closest program compiled earlier.
        const fields = String(program.cacheKey).split(',');
        let diff: string[] = [];
        for (const other of known) {
          if (other === program) continue;
          const theirs = String(other.cacheKey).split(',');
          if (theirs.length !== fields.length) continue;
          const changed = fields.flatMap((f, i) => f === theirs[i] ? [] : [`#${i}: ${theirs[i]!.slice(0, 40)} -> ${f.slice(0, 40)}`]);
          if (!diff.length || changed.length < diff.length) diff = changed;
        }
        g.__newPrograms.push({ full: String(program.cacheKey), atS: +((now - walkStart) / 1000).toFixed(2), name: program.name, fields: fields.length, diff: diff.slice(0, 6), tail: fields.slice(-3).join(',').slice(0, 160), users: usersOf(program) });
      }
      lastCell = cell; g.__frameTags.push(`${tags}@${Math.round(p.x / 16)},${Math.round(p.y / 16)}`);
      g.__frameRaf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(g.__frameRaf ?? 0);
    g.__frameRaf = requestAnimationFrame(tick);
    const persist = controller.persist;
    controller.persist = async function (kind: string) {
      const start = performance.now();
      const toPortable = this.toPortable;
      let snapshotMs = 0;
      this.toPortable = function () {
        const t = performance.now(); try { return toPortable.call(this); } finally { snapshotMs = performance.now() - t; }
      };
      // The repository's own synchronous work up to its first await:
      // validation and opening the transaction.
      const save = this.repo.save;
      let writeSyncMs = 0;
      this.repo.save = function (...args: unknown[]) {
        const t = performance.now(); const result = save.apply(this, args); writeSyncMs = performance.now() - t; return result;
      };
      try { return await persist.call(this, kind); }
      finally {
        this.toPortable = toPortable; this.repo.save = save;
        g.__saves.push({ kind, start, end: performance.now(), snapshotMs, writeSyncMs });
      }
    };
  });
}

test('ordinary autosaves while walking', async ({ page, browser }, testInfo) => {
  await page.addInitScript((view) => localStorage.setItem('elaris.testViewMode', view), VIEW);
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const saveBytes = await page.evaluate(async (visits) => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    const ring = [[0, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [2, 0], [2, 1]];
    for (const [x, y] of ring.slice(0, visits)) areas.enterWorldArea(scene.state, x, y);
    // Verdant Reach's road: open country, where streaming does the most work.
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = 80 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
    return JSON.stringify(scene.state).length;
  }, VISITS);
  await page.waitForFunction(() => {
    const g = globalThis as any; const scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(3_000);
  await page.locator('canvas').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  if (THROTTLE > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  }
  await instrument(page);
  if (STREAM_DEBUG) await page.evaluate(() => {
    const g = globalThis as any; const renderer = g.__renderer3d;
    g.__streamSteps = [] as Array<{ ms: number; made: string[] }>;
    g.__renderMs = [] as number[];
    // Per-step time inside the named pieces of a sync.
    g.__parts = {} as Record<string, number>;
    const time = (target: any, name: string, label = name): void => {
      const fn = target?.[name]; if (typeof fn !== 'function') return;
      target[name] = function (...a: unknown[]) {
        const t = performance.now(); try { return fn.apply(this, a); } finally { g.__parts[label] = (g.__parts[label] ?? 0) + performance.now() - t; }
      };
    };
    for (const name of ['computeEntitySignature', 'detectEntityEffects', 'buildResourceNode', 'removeEntityVisual', 'buildPlacedStructure']) time(renderer, name);
    const world = renderer.world;
    time(renderer.resourceGrounding, 'sync', 'resourceGrounding.sync');
    time(renderer.contactShadows, 'syncResources', 'contactShadows.syncResources');
    time(world.vegetation, 'syncStructures', 'vegetation.syncStructures');
    time(world.constructionArt, 'sync', 'constructionArt.sync');
    time(world.entrance ?? renderer.entrance, 'syncUnderstory', 'entrance.syncUnderstory');
    const original = renderer.syncEntitySteps;
    renderer.syncEntitySteps = function (...args: unknown[]) {
      const inner = original.apply(this, args);
      let step = 0;
      return {
        next() {
          const root = renderer.world.entityRoot, before = new Set(root.children);
          g.__parts = {};
          const t = performance.now(); const result = inner.next(); const ms = performance.now() - t;
          const parts = Object.entries(g.__parts as Record<string, number>).filter(([, v]) => v > .3)
            .sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`);
          const made = root.children.filter((c: any) => !before.has(c)).map((c: any) => c.userData.speciesId ?? c.name.replace(/-\d+$/, ''));
          g.__streamSteps.push({ ms, made: [`#${step++}${result.done ? ' end' : ''}`, ...made, ...(parts.length ? [`[${parts.join('; ')}]`] : [])] });
          return result;
        },
        return: (v: unknown) => inner.return(v), throw: (e: unknown) => inner.throw(e), [Symbol.iterator]() { return this; },
      };
    };
    const frame = renderer.renderFrame;
    renderer.renderFrame = function (...args: unknown[]) {
      const t = performance.now(); try { return frame.apply(this, args); } finally { g.__renderMs.push(performance.now() - t); }
    };
  });
  if (TRACE) await browser.startTracing(page, { categories: [
    'devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame',
    'v8', 'v8.execute', 'disabled-by-default-v8.cpu_profiler', 'disabled-by-default-v8.gc', 'blink.user_timing', 'gpu',
  ] });

  const until = Date.now() + WALK_MS;
  // Along the road and back, with detours off it.
  const keys = ['KeyA', 'KeyW', 'KeyD', 'KeyD', 'KeyS', 'KeyA']; // WASD: arrows turn in first person
  if (SPRINT) await page.keyboard.press('Shift'); // Shift toggles keyboard sprint
  for (let i = 0; Date.now() < until; i++) {
    const key = keys[i % keys.length]!;
    // TURN=1 sweeps the view while moving, the way a player looks around.
    const turn = TURN ? (i % 2 ? 'ArrowLeft' : 'ArrowRight') : null;
    await page.keyboard.down(key);
    if (turn) await page.keyboard.down(turn);
    await page.waitForTimeout(2_500);
    if (turn) await page.keyboard.up(turn);
    await page.keyboard.up(key);
  }
  await page.waitForTimeout(500);
  if (TRACE) {
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir('tmp/perf', { recursive: true });
    await writeFile(`tmp/perf/walking-trace-${testInfo.project.name}.json`, await browser.stopTracing());
  }

  const travelled = await page.evaluate(() => {
    const p = (globalThis as any).__game.scene.getScene('world').state.player;
    return `${Math.round(p.x / 16)},${Math.round(p.y / 16)}`;
  });
  const report = await page.evaluate(() => {
    const g = globalThis as any;
    cancelAnimationFrame(g.__frameRaf);
    const frames = (g.__frames as Array<[number, number]>).slice(1);
    const saves = g.__saves as Array<{ kind: string; start: number; end: number; snapshotMs: number; writeSyncMs: number }>;
    // A frame that ends during or just after a save window carries its cost.
    const inSave = (at: number): boolean => saves.some((save) => at >= save.start && at <= save.end + 20);
    const during = frames.filter(([at]) => inSave(at)).map(([, ms]) => ms);
    const outside = frames.filter(([at]) => !inSave(at)).map(([, ms]) => ms);
    const stats = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      const pick = (q: number) => sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!.toFixed(1) : null;
      return { count: values.length, median: pick(0.5), p95: pick(0.95), max: sorted.length ? +sorted.at(-1)!.toFixed(1) : null, over33: values.filter(v => v > 33.4).length };
    };
    const tags = (g.__frameTags as string[]).slice(1);
    const t0 = frames[0]?.[0] ?? 0;
    const slow = frames.map(([at, ms], i) => ({ ms: +ms.toFixed(1), atS: +((at - t0) / 1000).toFixed(2), tag: tags[i] || '-', save: inSave(at) }))
      .filter((f) => f.ms > 40).sort((a, b) => b.ms - a.ms).slice(0, 20);
    return {
      softKeysAtStart: g.__softKeysAtStart,
      newPrograms: g.__newPrograms,
      slowFrames: slow,
      saveCount: saves.length,
      saveTotalMs: stats(saves.map(s => s.end - s.start)),
      saveSnapshotMs: stats(saves.map(s => s.snapshotMs)),
      saveWriteSyncMs: stats(saves.map(s => s.writeSyncMs)),
      framesDuringSaves: stats(during),
      framesOutsideSaves: stats(outside),
    };
  });
  // The database copies the save on the main thread: once to read the old
  // current (for the backup), and once per put. structuredClone is a close proxy.
  const cloneMs = await page.evaluate(() => {
    const g = globalThis as any;
    const portable = g.__controller.toPortable();
    const times: number[] = [];
    for (let i = 0; i < 10; i++) { const t = performance.now(); structuredClone(portable); times.push(performance.now() - t); }
    times.sort((a, b) => a - b);
    return +times[5]!.toFixed(1);
  });
  const streaming = STREAM_DEBUG ? await page.evaluate(() => {
    const g = globalThis as any;
    const steps = g.__streamSteps as Array<{ ms: number; made: string[] }>;
    const sorted = [...steps].sort((a, b) => b.ms - a.ms);
    const render = [...(g.__renderMs as number[])].sort((a, b) => b - a);
    return {
      steps: steps.length, over4ms: steps.filter(s => s.ms > 4).length,
      slowest: sorted.slice(0, 12).map(s => `${s.ms.toFixed(1)} ms: ${s.made.join(', ') || '(none built)'}`),
      renderFrameTop: render.slice(0, 8).map(v => +v.toFixed(1)),
    };
  }) : null;
  const summary = { streaming, endTile: travelled, cloneMedianMs: cloneMs, project: testInfo.project.name, view: VIEW, visits: VISITS, throttle: THROTTLE, saveJsonKb: Math.round(saveBytes / 1024), ...report };
  console.log(JSON.stringify(summary, null, 2));
  await testInfo.attach('walking-saves', { body: JSON.stringify(summary, null, 2), contentType: 'application/json' });
});
