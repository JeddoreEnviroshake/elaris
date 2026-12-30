import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * What a raider costs in the running game, old rig against Blender model.
 * Both are measured on one page in alternating rounds, so noise on the
 * machine lands on both. Also proves its first frame compiles no
 * shader. Run one project at a time: they would share the GPU.
 *
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts raider-model-cost --project=phone-viewport
 * KIND=sentinel picks the raider. COLD=1 stops after the first-sight check. MODE=quality|performance picks the graphics, COUNT how many stand in view.
 */
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const COUNT = Number(process.env.COUNT ?? 8);
const KIND = process.env.KIND ?? 'snarlfox';
const MODE = process.env.MODE ?? 'quality';

test(`${KIND} frame cost`, async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async (mode) => {
    const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
    graphicsSettings.set(mode);
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = 60 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState(); scene.beginAreaTransition();
  }, MODE);
  await page.waitForFunction(() => {
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_000);
  await page.evaluate(async () => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.look.yawDegrees = 270; firstPersonView.look.pitchDegrees = -4;
    const g = globalThis as any, renderer = g.__renderer3d, scene = g.__game.scene.getScene('world');
    const times: number[] = []; let round = 0;
    const render = renderer.finish.render;
    renderer.finish.render = function () { const t = performance.now(); render.call(this); times.push(performance.now() - t); };
    g.measureCreatures = async (kindId: string, kind: 'none' | 'old' | 'new', count: number, frames: number) => {
      const url = new URL(location.href); url.searchParams.set('creatureModels', kind === 'old' ? '0' : '1'); history.replaceState(null, '', url);
      const { state } = scene; round++;
      state.raiders = []; state.player.hp = state.player.maxHp = 10_000;
      const at = (i: number) => ({ x: Math.round(state.player.x + (4 + (i % 4) * 2.2) * 16), y: Math.round(state.player.y + ((i % 4) * .8 + (i < 4 ? -3.4 : 1.4)) * 16) });
      const herd = kind === 'none' ? [] : Array.from({ length: count }, (_, i) => ({ id: `c${round}-${i}`, speciesId: kindId, ...at(i), homeX: at(i).x, homeY: at(i).y,
        hp: 90, maxHp: 90, level: 1, aggroUntilTick: 0, fleeUntilTick: 0, captureBonusBps: 0, encounterCooldownUntilTick: 0, nextAttackTick: state.tick + 99_999 }));
      const place = () => { state.wildCreatures = herd; };
      const frame = () => { herd.forEach((creature, i) => Object.assign(creature, at(i))); return new Promise(resolve => requestAnimationFrame(resolve)); };
      const programs = new Set(renderer.renderer.info.programs);
      place(); times.length = 0;
      const until = performance.now() + 700; while (performance.now() < until) await frame();
      const first = Math.max(...times);
      times.length = 0; let draws = 0, triangles = 0;
      for (let i = 0; i < frames; i++) { await frame(); const s = renderer.getSnapshot(); draws = Math.max(draws, s.drawCalls); triangles = Math.max(triangles, s.triangles); }
      return { times: [...times], first, compiled: renderer.renderer.info.programs.filter((program: any) => !programs.has(program)).map((program: any) => {
          // Name what differs from the closest program that was already there.
          const key = String(program.cacheKey).split(','); let best: string[] = [], score = Infinity;
          for (const other of programs as Set<any>) {
            const parts = String(other.cacheKey).split(','); if (parts.length !== key.length) continue;
            const apart = parts.map((part, i) => part === key[i] ? '' : `${i}: ${part.slice(-60)} -> ${key[i]!.slice(-60)}`).filter(Boolean);
            if (apart.length < score) { score = apart.length; best = apart; }
          }
          return `${program.name} ${program.type ?? ''} ${best.join(' | ')}`;
        }), draws, triangles, mode: renderer.getSnapshot().graphicsMode };
    };
  });
  const run = (kind: string, frames = 40) => page.evaluate(([id, k, n, f]) => (globalThis as any).measureCreatures(id, k, n, f), [KIND, kind, COUNT, frames] as const);
  await run('none', 40); // the turned camera meets the scenery first
  const cold = await run('new', 20);
  await page.screenshot({ path: `tmp/${KIND}/game-${info.project.name}-${MODE}.png` });
  console.log('first sight', cold.first.toFixed(1), 'ms', JSON.stringify(cold.compiled));
  expect(cold.mode).toBe(MODE);
  expect(cold.compiled).toEqual([]);
  if (process.env.COLD) return;
  if (THROTTLE > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const rounds: Record<string, any[]> = { none: [], old: [], new: [] };
  for (let i = 0; i < 3; i++) for (const kind of i % 2 ? ['new', 'old', 'none'] : ['none', 'old', 'new']) rounds[kind]!.push(await run(kind));
  const quantile = (values: number[], q: number) => +[...values].sort((a, b) => a - b)[Math.floor(values.length * q)]!.toFixed(2);
  const report = Object.fromEntries(Object.entries(rounds).map(([kind, list]) => {
    const times = list.flatMap(r => r.times);
    return [kind, { frames: times.length, p50: quantile(times, .5), p95: quantile(times, .95), perRound: list.map(r => quantile(r.times, .5)), draws: Math.max(...list.map(r => r.draws)), triangles: Math.max(...list.map(r => r.triangles)) }];
  }));
  console.log(JSON.stringify({ kind: KIND, project: info.project.name, mode: cold.mode, throttle: THROTTLE, count: COUNT, firstFrameMs: +cold.first.toFixed(1), ...report }, null, 1));
  expect(errors).toEqual([]);
  expect(report.new!.draws).toBeLessThan(report.old!.draws);
});
