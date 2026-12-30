import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Where a moving frame's time goes, phase by phase, and which phases line up
 * with the slow frames. Sprints along the Verdant Reach road (turning on
 * alternate legs) at THROTTLE× CPU slowdown and times, per rAF:
 * the world-stream budgets, build-ahead, shown-neighbour upkeep, the final
 * render (split by whether the shadow map redrew), the HUD refresh, and the
 * fixed-step simulation.
 *
 * Run: THROTTLE=4 npx playwright test -c tests/perf/playwright.perf.config.ts frame-phases --project=phone-viewport
 */

const THROTTLE = Number(process.env.THROTTLE ?? 4);
const WALK_MS = Number(process.env.WALK_MS ?? 30_000);
const SPRINT = process.env.SPRINT !== '0';

test('frame phases while sprinting', async ({ page }, testInfo) => {
  // Meshes the relief safety net had to dress after drawing them (each is one frame drawn flat).
  const reliefStragglers: string[] = [];
  page.on('console', (message) => { if (message.text().startsWith('Terrain relief: dressed')) reliefStragglers.push(message.text()); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = 80 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  });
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
  await page.waitForTimeout(1_000);
  await page.evaluate(() => {
    const g = globalThis as any;
    const r = g.__renderer3d;
    const scene = g.__game.scene.getScene('world');
    g.__cur = {} as Record<string, number>;
    g.__rows = [] as Array<Record<string, number>>;
    const wrap = (target: any, name: string, label: string): void => {
      const fn = target?.[name]; if (typeof fn !== 'function') { console.warn('no', label); return; }
      target[name] = function (...a: unknown[]) {
        const t = performance.now();
        try { return fn.apply(this, a); } finally { g.__cur[label] = (g.__cur[label] ?? 0) + performance.now() - t; }
      };
    };
    wrap(r, 'streamEntities', 'streamEntities');
    wrap(r, 'streamTownRooms', 'streamRooms');
    wrap(r, 'buildAhead', 'buildAhead');
    { wrap(r, 'startBuildAhead', 'ahead.start'); wrap(r, 'retireSpare', 'ahead.retire'); wrap(r, 'prepareSlot', 'ahead.prepare'); wrap(r.terrainRelief, 'dress', 'ahead.dress'); }
    wrap(r, 'syncShownNeighbour', 'syncNeighbour');
    wrap(r, 'maintainShownNeighbour', 'maintainNeighbour');
    wrap(r, 'dressWorldRelief', 'dressRelief');
    wrap(r.contactShadows, 'update', 'contactShadows');
    if (r.world?.townsfolk) wrap(r.world.townsfolk, 'update', 'townsfolk');
    // Count every pass's draws in a frame (the composer renders several).
    r.renderer.info.autoReset = false;
    const finish = r.finish;
    const render = finish.render;
    finish.render = function (...a: unknown[]) {
      const shadow = r.renderer.shadowMap.needsUpdate && r.renderer.shadowMap.enabled;
      const t = performance.now();
      try { return render.apply(this, a); } finally {
        g.__cur[shadow ? 'renderWithShadow' : 'renderNoShadow'] = performance.now() - t;
        g.__cur.calls = r.renderer.info.render.calls;
        g.__cur.tris = r.renderer.info.render.triangles / 1000;
      }
    };
    wrap(scene, 'refreshHudNow', 'hud');
    if (scene.refreshMenusNow) wrap(scene, 'refreshMenusNow', 'hudMenus');
    wrap(r.renderer.shadowMap, 'render', 'shadowPass');
    wrap(scene.loop, 'advance', 'simulation');
    const frame = r.renderFrame;
    // renderFrame is registered with Phaser by reference; time the whole Phaser step instead.
    let last = performance.now();
    const tick = (now: number): void => {
      g.__cur.frame = now - last; last = now;
      g.__rows.push(g.__cur); g.__cur = {}; r.renderer.info.reset();
      g.__raf = requestAnimationFrame(tick);
    };
    g.__raf = requestAnimationFrame(tick);
    void frame;
  });

  // PROFILE=<phase function>: sample the CPU during the walk and list what ran inside that
  // function (e.g. PROFILE=buildAhead), to find spikes the phase timers can't see into.
  const profileTarget = process.env.PROFILE;
  const profiler = profileTarget ? await page.context().newCDPSession(page) : null;
  if (profiler) { await profiler.send('Profiler.enable'); await profiler.send('Profiler.setSamplingInterval', { interval: 100 }); await profiler.send('Profiler.start'); }
  const until = Date.now() + WALK_MS;
  const keys = ['KeyW', 'KeyD', 'KeyS', 'KeyA'];
  if (SPRINT) await page.keyboard.press('Shift');
  for (let i = 0; Date.now() < until; i++) {
    const turn = i % 2 ? 'ArrowLeft' : null;
    await page.keyboard.down(keys[i % keys.length]!);
    if (turn) await page.keyboard.down(turn);
    await page.waitForTimeout(2_500);
    if (turn) await page.keyboard.up(turn);
    await page.keyboard.up(keys[i % keys.length]!);
  }

  if (profiler) {
    const { profile } = await profiler.send('Profiler.stop');
    const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map<number, number>(); for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const name = (n: any) => `${n.callFrame.functionName || '(anon)'} ${String(n.callFrame.url).replace(/.*\/(src|deps)\//, '$1/').replace(/\?.*/, '')}:${n.callFrame.lineNumber + 1}`;
    const inclusive = new Map<string, number>(), self = new Map<string, number>(); let total = 0;
    profile.samples!.forEach((id, i) => {
      const dt = (profile.timeDeltas![i] ?? 0) / 1000; const chain: string[] = [];
      for (let x: number | undefined = id; x !== undefined; x = parent.get(x)) chain.push(name(nodes.get(x)));
      if (!chain.some((k) => k.startsWith(`${profileTarget} `))) return;
      total += dt; self.set(chain[0]!, (self.get(chain[0]!) ?? 0) + dt);
      const seen = new Set<string>(); for (const k of chain) if (!seen.has(k)) { seen.add(k); inclusive.set(k, (inclusive.get(k) ?? 0) + dt); }
    });
    // Long unbroken stretches inside the target: what each spike was made of.
    const spikes: string[] = [];
    let run: { ms: number; parts: Map<string, number> } | null = null;
    const closeRun = () => { if (run && run.ms > 20) spikes.push(`${run.ms.toFixed(0)} ms: ` + [...run.parts].filter(([k]) => k.includes('src/')).sort((a, b) => b[1] - a[1]).slice(3, 12).map(([k, v]) => `${k.split(' ')[0]} ${v.toFixed(0)}`).join(', ')); run = null; };
    profile.samples!.forEach((id, i) => {
      const dt = (profile.timeDeltas![i] ?? 0) / 1000; const chain: string[] = [];
      for (let x: number | undefined = id; x !== undefined; x = parent.get(x)) chain.push(name(nodes.get(x)));
      if (!chain.some((k) => k.startsWith(`${profileTarget} `))) { closeRun(); return; }
      run ??= { ms: 0, parts: new Map() }; run.ms += dt;
      for (const k of new Set(chain)) run.parts.set(k, (run.parts.get(k) ?? 0) + dt);
    });
    closeRun();
    console.log(`SPIKES in ${profileTarget}:\n${spikes.join('\n')}`);
    const top = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
    console.log(`PROFILE ${profileTarget}: ${total.toFixed(0)} ms sampled\n-- inclusive --\n${top(inclusive, 40)}\n-- self --\n${top(self, 20)}`);
  }

  const report = await page.evaluate(() => {
    const g = globalThis as any;
    cancelAnimationFrame(g.__raf);
    const rows = (g.__rows as Array<Record<string, number> & { frame: number }>).slice(2);
    const phases = new Set<string>(); for (const row of rows) for (const k of Object.keys(row)) if (k !== 'frame' && k !== 'calls') phases.add(k);
    const stat = (values: number[]) => {
      const s = [...values].sort((a, b) => a - b); const q = (p: number) => +(s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0).toFixed(2);
      return { n: s.length, mean: +(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)).toFixed(2), p50: q(.5), p95: q(.95), max: q(1) };
    };
    const slow = rows.filter(r => r.frame > 25), ok = rows.filter(r => r.frame <= 25);
    const byPhase: Record<string, unknown> = {};
    for (const p of phases) {
      const all = rows.map(r => r[p] ?? 0);
      byPhase[p] = { all: stat(all), meanInSlow: +(slow.reduce((a, r) => a + (r[p] ?? 0), 0) / Math.max(1, slow.length)).toFixed(2),
        meanInOk: +(ok.reduce((a, r) => a + (r[p] ?? 0), 0) / Math.max(1, ok.length)).toFixed(2), framesUsing: all.filter(v => v > .05).length };
    }
    const shadowFrames = rows.filter(r => r.renderWithShadow !== undefined);
    return {
      frames: stat(rows.map(r => r.frame)),
      over25: slow.length, over33: rows.filter(r => r.frame > 33.4).length,
      slowWithShadowRedraw: slow.filter(r => r.renderWithShadow !== undefined).length,
      shadowRedrawShare: +(shadowFrames.length / Math.max(1, rows.length)).toFixed(2),
      byPhase,
      // How main-render time follows draw calls: mean render (no shadow redraw) per draw-call bucket.
      renderByCalls: (() => {
        const buckets = new Map<number, number[]>();
        for (const row of rows) if (row.renderNoShadow !== undefined && row.calls) {
          const b = Math.floor(row.calls / 50) * 50; (buckets.get(b) ?? buckets.set(b, []).get(b)!).push(row.renderNoShadow);
        }
        return [...buckets].sort((a, b) => a[0] - b[0]).map(([b, v]) => `${b}-${b + 49} calls: n=${v.length} mean ${(v.reduce((x, y) => x + y, 0) / v.length).toFixed(1)} ms`);
      })(),
      calls: stat(rows.filter(r => r.calls).map(r => r.calls!)), ktris: stat(rows.filter(r => r.tris).map(r => r.tris!)),
      worst: [...rows].sort((a, b) => b.frame - a.frame).slice(0, 10).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(1)]))),
    };
  });
  console.log(JSON.stringify({ project: testInfo.project.name, throttle: THROTTLE, sprint: SPRINT, reliefStragglers: reliefStragglers.length, ...report }, null, 2));
});
