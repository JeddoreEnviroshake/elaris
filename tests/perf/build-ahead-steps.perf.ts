import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Which build-ahead steps blow their 4 ms slice, and what runs inside them.
 *
 * Stands near a border so the neighbour builds ahead at once, at THROTTLE×
 * CPU slowdown, and times every step of `buildWorldSteps` plus the final
 * `prepareSlot`. Every method of the renderer and its helpers (and of the
 * scenery classes it builds) is wrapped, so each slow step lists the calls
 * that ran inside it, by inclusive time.
 *
 * TARGETS picks borders: `elaris` (Verdant Reach → Elaris, the heaviest),
 * `wild` (Verdant Reach → the wilderness south of it). Default: both.
 *
 * Run: THROTTLE=4 npx playwright test -c tests/perf/playwright.perf.config.ts build-ahead-steps --project=phone-viewport
 */

const THROTTLE = Number(process.env.THROTTLE ?? 4);
const SLOW_MS = Number(process.env.SLOW_MS ?? 6);
const TARGETS = (process.env.TARGETS ?? 'elaris,wild').split(',');
const SPOTS: Record<string, { tile: [number, number]; to: string }> = {
  elaris: { tile: [30, 80], to: '0,0' },
  wild: { tile: [80, 130], to: '1,1' },
  east: { tile: [130, 80], to: '2,0' },
  north: { tile: [80, 30], to: '1,-1' },
};

test('build-ahead step costs', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const g = globalThis as any;
    const r = g.__renderer3d;
    g.__stack = [] as Array<Record<string, number>>;
    g.__wrapped = new WeakSet();
    const record = (label: string, ms: number): void => {
      const frame = g.__stack.at(-1); if (frame) frame[label] = (frame[label] ?? 0) + ms;
    };
    const timeGenerator = (label: string, inner: any): any => ({
      next(v?: unknown) { const t = performance.now(); try { return inner.next(v); } finally { record(label, performance.now() - t); } },
      return: (v: unknown) => inner.return(v), throw: (e: unknown) => inner.throw(e), [Symbol.iterator]() { return this; },
    });
    const wrapAll = (target: any, prefix: string): void => {
      if (!target || g.__wrapped.has(target)) return; g.__wrapped.add(target);
      const names = new Set<string>();
      for (let o = target; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) for (const n of Object.getOwnPropertyNames(o)) names.add(n);
      for (const name of names) {
        if (name === 'constructor' || name === 'renderFrame' || name === 'renderFrameNow') continue;
        const d = (() => { for (let o = target; o; o = Object.getPrototypeOf(o)) { const x = Object.getOwnPropertyDescriptor(o, name); if (x) return x; } })();
        if (!d || typeof d.value !== 'function' || d.get) continue;
        const fn = d.value; const label = `${prefix}.${name}`;
        try {
          target[name] = function (...a: unknown[]) {
            const t = performance.now();
            const result = fn.apply(this, a);
            const ms = performance.now() - t;
            if (result && typeof result.next === 'function' && typeof result[Symbol.iterator] === 'function') { record(label + ' (call)', ms); return timeGenerator(label, result); }
            record(label, ms);
            return result;
          };
        } catch { /* read-only */ }
      }
    };
    wrapAll(r, 'r');
    for (const key of ['terrainRelief', 'models', 'regionalTrees', 'finish', 'contactShadows', 'resourceGrounding', 'templePlaceholders']) wrapAll(r[key], key);
    for (const [path, names] of [
      ['/src/three/areaContinuationScenery.ts', ['ContinuationScenery']],
      ['/src/three/quaterniusArt.ts', ['VegetationStream']],
      ['/src/three/townEntrance.ts', ['TownEntrance']],
      ['/src/three/quaterniusArt.ts', ['QuaterniusArt']],
      ['/src/three/townsfolk.ts', ['Townsfolk']],
      ['/src/three/routeScenery.ts', ['RouteScenery']],
    ] as const) {
      try { const m = await import(path as string); for (const n of names) if (m[n]) wrapAll(m[n].prototype, n); } catch { /* module moved */ }
    }
    // Time each step of a build-ahead, and the compile that follows it.
    g.__steps = [] as Array<{ ms: number; area: string; parts: Record<string, number>; added: string[] }>;
    const original = r.buildWorldSteps;
    r.buildWorldSteps = function (ahead: boolean) {
      const inner = original.call(this, ahead);
      const area = () => r.world?.areaKey ?? '?';
      return {
        next() {
          g.__stack.push({});
          // Label module code by what the step adds to the world.
          const roots = (): any[] => [r.world?.root, r.world?.entityRoot, r.worldRoot].filter(Boolean);
          const before = new Set(roots().flatMap(x => x.children));
          const t = performance.now();
          try { return inner.next(); } finally {
            const ms = performance.now() - t;
            const added = [...new Set(roots().flatMap(x => x.children).filter(c => !before.has(c)).map((c: any) => (c.name || c.type).replace(/-\d+$/, '')))];
            g.__steps.push({ ms, area: ahead ? `ahead ${area()}` : `now ${area()}`, parts: g.__stack.pop(), added });
          }
        },
        return: (v: unknown) => inner.return(v), throw: (e: unknown) => inner.throw(e), [Symbol.iterator]() { return this; },
      };
    };
  });
  if (process.env.ORDER === '1') await page.evaluate(() => { (globalThis as any).__order = true; });
  if (THROTTLE > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  }
  const reports: unknown[] = [];
  for (const name of TARGETS) {
    const spot = SPOTS[name]!;
    await page.evaluate(async ({ tile }) => {
      const g = globalThis as any;
      const areas = await import('/src/simulation/areas.ts' as string);
      const scene = g.__game.scene.getScene('world');
      areas.enterWorldArea(scene.state, 1, 0);
      scene.state.player.x = tile[0] * 16 + 8; scene.state.player.y = tile[1] * 16 + 8;
      scene.snapRenderPoseToState();
      scene.beginAreaTransition();
    }, spot);
    await page.waitForFunction(() => {
      const g = globalThis as any; const scene = g.__game.scene.getScene('world');
      return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
    }, undefined, { timeout: 60_000 });
    await page.evaluate(() => { (globalThis as any).__steps.length = 0; });
    await page.waitForFunction((to) => {
      const s = (globalThis as any).__renderer3d.getSnapshot();
      return s.spareReady && s.spareArea === to;
    }, spot.to, { timeout: 180_000, polling: 100 });
    reports.push(await page.evaluate(({ name, slow }) => {
      const steps = ((globalThis as any).__steps as Array<{ ms: number; area: string; parts: Record<string, number>; added: string[] }>).filter(s => s.area.startsWith('ahead'));
      const total = steps.reduce((a, s) => a + s.ms, 0);
      const describe = (s: { ms: number; parts: Record<string, number>; added: string[] }) => {
        const parts = Object.entries(s.parts).filter(([, v]) => v > .4).sort((a, b) => b[1] - a[1]).slice(0, 7)
          .map(([k, v]) => `${k} ${v.toFixed(1)}`);
        return `${s.ms.toFixed(1)} ms: ${parts.join('; ') || '(module code)'}${s.added.length ? ` | added ${s.added.slice(0, 5).join(', ')}` : ''}`;
      };
      return {
        border: name, steps: steps.length, totalMs: +total.toFixed(0),
        over4: steps.filter(s => s.ms > 4).length, overSlow: steps.filter(s => s.ms > slow).length,
        // In build order, so steps with no wrapped calls show where they sit (ORDER=1).
        order: (globalThis as any).__order ? steps.map((s, i) => `${i} ${s.ms.toFixed(0)}${(() => { const top = Object.entries(s.parts).sort((a, b) => b[1] - a[1])[0]; return top && top[0] !== 'r.buildWorldSteps' ? ' ' + top[0] : ''; })()}${s.added.length ? ' +' + s.added.slice(0, 2).join(',') : ''}`).join(' | ') : undefined,
        slowest: [...steps].sort((a, b) => b.ms - a.ms).slice(0, Number(24) || 14).map(describe),
      };
    }, { name, slow: SLOW_MS }));
  }
  console.log(JSON.stringify({ project: testInfo.project.name, throttle: THROTTLE, reports }, null, 2));
});
