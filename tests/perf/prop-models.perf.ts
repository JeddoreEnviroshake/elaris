import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * A Blender prop in the running game against its stand-in: first sight must
 * compile nothing, and drawing it must not take longer. PROP=supply-cart.
 * Pictures land in tmp/<prop>/game.png: stand-in, then each state of the model.
 */
const PROP = process.env.PROP ?? 'supply-cart';
const COUNT = Number(process.env.COUNT ?? 6);

test(`the ${PROP} in the game`, async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string); graphicsSettings.set('quality');
    const areas = await import('/src/simulation/areas.ts' as string), scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0); scene.state.player.x = 60 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState(); scene.beginAreaTransition();
  });
  await page.waitForFunction(() => {
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(1_500);
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(async ({ prop, count }) => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.look.yawDegrees = 270; firstPersonView.look.pitchDegrees = -8;
    const { buildSupplyCart } = await import('/src/three/supplyCart.ts' as string), { createGlobeKey } = await import('/src/three/globeKey.ts' as string);
    const g = globalThis as any, renderer = g.__renderer3d, { state } = g.__game.scene.getScene('world'), px = state.player.x, py = state.player.y;
    const build = (stage: number, x: number, z: number, plain: boolean) => {
      const url = new URL(location.href); url.searchParams.set('propModels', plain ? '0' : '1'); history.replaceState(null, '', url);
      if (prop === 'supply-cart') return buildSupplyCart('look', x, z, stage === 0);
      const key = createGlobeKey(stage); key.position.set(x / 16, .02, z / 16); key.rotation.y = 1.2; return key;
    };
    let shown: any[] = [], times: number[] = [], onFrame: (() => void) | null = null;
    const render = renderer.finish.render;
    renderer.finish.render = function () { const t = performance.now(); render.call(this); times.push(performance.now() - t); onFrame?.(); };
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const clear = () => { for (const root of shown) root.removeFromParent(); shown = []; };
    g.clearProps = clear;
    g.measureProps = async (kind: string, stage: number) => {
      state.wildCreatures = []; state.raiders = []; clear();
      const programs = new Set(renderer.renderer.info.programs);
      if (kind !== 'none') for (let i = 0; i < count; i++) { const root = build(stage, px + (4 + (i % 3) * 3) * 16, py + (i < 3 ? -2.2 : 2) * 16, kind === 'old'); shown.push(root); renderer.entityRoot.add(root); }
      for (let i = 0; i < 15; i++) await frame();
      times = []; let draws = 0, triangles = 0; // Peaks: only some frames redraw the shadows.
      for (let i = 0; i < 40; i++) { await frame(); const s = renderer.getSnapshot(); draws = Math.max(draws, s.drawCalls); triangles = Math.max(triangles, s.triangles); }
      return { times: [...times], draws, triangles, compiled: renderer.renderer.info.programs.filter((p: any) => !programs.has(p)).length };
    };
    g.lookAtProp = async (stages: [number, boolean][], distance: number) => {
      const shots: HTMLCanvasElement[] = [];
      for (const [stage, plain] of stages) {
        clear(); const root = build(stage, px + distance * 16, py, plain); shown.push(root); renderer.entityRoot.add(root); for (let i = 0; i < 12; i++) await frame();
        await new Promise<void>((resolve) => { onFrame = () => { onFrame = null; const source = renderer.renderer.domElement, side = Math.min(source.width, source.height), copy = document.createElement('canvas'); copy.width = copy.height = 480;
          copy.getContext('2d')!.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, 480, 480); shots.push(copy); resolve(); }; });
      }
      clear(); const sheet = document.createElement('canvas'); sheet.width = 480 * shots.length; sheet.height = 480; shots.forEach((shot, i) => sheet.getContext('2d')!.drawImage(shot, i * 480, 0)); return sheet.toDataURL('image/png');
    };
  }, { prop: PROP, count: COUNT });
  const full = PROP === 'supply-cart' ? 1 : 4;
  const run = (kind: string) => page.evaluate(([k, s]) => (globalThis as any).measureProps(k, s), [kind, full] as const);
  await run('none');
  const cold = await run('new');
  mkdirSync(`tmp/${PROP}`, { recursive: true });
  if (info.project.name === 'desktop') {
    const png: string = await page.evaluate(([stages, d]) => (globalThis as any).lookAtProp(stages, d), [PROP === 'supply-cart' ? [[1, true], [1, false], [0, false]] : [[4, true], [0, false], [2, false], [3, false], [4, false]], PROP === 'supply-cart' ? 2.6 : 4.6] as const);
    writeFileSync(`tmp/${PROP}/game.png`, Buffer.from(png.split(',')[1]!, 'base64'));
  } else await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const rounds: Record<string, any[]> = { none: [], old: [], new: [] };
  for (let i = 0; i < 4; i++) for (const kind of i % 2 ? ['new', 'old', 'none'] : ['none', 'old', 'new']) rounds[kind]!.push(await run(kind));
  const quantile = (values: number[], q: number) => +[...values].sort((a, b) => a - b)[Math.floor(values.length * q)]!.toFixed(1);
  for (const [kind, list] of Object.entries(rounds)) { const times = list.flatMap(r => r.times); console.log(info.project.name, kind, 'p50', quantile(times, .5), 'p95', quantile(times, .95), 'draws', list[0].draws, 'triangles', list[0].triangles); }
  expect(cold.compiled).toBe(0);
  expect(rounds['new']![0].draws).toBeLessThan(rounds['old']![0].draws);
});
