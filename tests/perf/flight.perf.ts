import { test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * The flight test against sprinting on foot: the same straight line east
 * through Verdant Reach and over its border, at THROTTLE× CPU slowdown.
 * MODE=ground|fly. Also saves tmp/flight/*.png from the air.
 */
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const MODE = process.env.MODE ?? 'fly';

test('flight frames', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, `render=3d&flight=${MODE === 'fly' ? 1 : 0}`);
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const view = await import('/src/three/firstPersonView.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = 70 * 16 + 8; scene.state.player.y = 84 * 16 + 8;
    scene.snapRenderPoseToState(); scene.beginAreaTransition();
    view.firstPersonView.look.yawDegrees = -90;
  });
  await page.waitForFunction(() => {
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(2_000);
  const shot = (name: string) => page.screenshot({ path: `tmp/flight/${info.project.name}-${MODE}-${name}.png` });
  if (MODE === 'fly') {
    await page.keyboard.down('Space'); await page.waitForTimeout(3_200); await page.keyboard.up('Space');
    await shot('first-person');
    await page.evaluate(async () => { (await import('/src/three/firstPersonView.ts' as string)).firstPersonView.setThirdPerson?.(true); });
    await page.waitForTimeout(600); await shot('third-person');
    await page.evaluate(async () => { (await import('/src/three/firstPersonView.ts' as string)).firstPersonView.setThirdPerson?.(false); });
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const g = globalThis as any, r = g.__renderer3d, scene = g.__game.scene.getScene('world');
    g.__rows = []; r.renderer.info.autoReset = false;
    let last = performance.now(), render = 0, ahead = 0;
    for (const [target, name, add] of [[r.finish, 'render', (ms: number) => { render += ms; }], [r, 'buildAhead', (ms: number) => { ahead += ms; }]] as any[]) {
      const fn = target[name]; target[name] = function (...a: unknown[]) { const t = performance.now(); try { return fn.apply(this, a); } finally { add(performance.now() - t); } };
    }
    const tick = (now: number): void => {
      g.__rows.push({ frame: now - last, render, ahead, calls: r.renderer.info.render.calls, tris: r.renderer.info.render.triangles,
        area: scene.state.currentArea.key, x: scene.state.player.x / 16, up: scene.state.player.elevation ?? 0, cover: scene.transitioningArea, ready: r.spare?.areaKey === '2,0' && r.spare.ready === true, started: r.spare?.areaKey === '2,0' });
      last = now; render = ahead = 0; r.renderer.info.reset(); requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.keyboard.press('Shift');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(MODE === 'fly' ? 11_000 : 14_000); await page.keyboard.up('KeyW');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await shot('end');
  const rows = await page.evaluate(() => (globalThis as any).__rows) as Array<Record<string, any>>;
  const of = (key: string, q: number) => { const v = rows.map((row) => row[key] as number).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(v.length * q))]!.toFixed(1); };
  console.log(`${info.project.name} ${MODE}: ${rows.length} frames, x ${rows[0]!.x.toFixed(0)} -> ${rows.at(-1)!.x.toFixed(0)} in ${rows.at(-1)!.area}, height ${rows.at(-1)!.up}`
    + `\n frame p50 ${of('frame', .5)} p95 ${of('frame', .95)} max ${of('frame', 1)}; over 25 ms ${rows.filter((r) => r.frame > 25).length}, over 50 ms ${rows.filter((r) => r.frame > 50).length}`
    + `\n render p50 ${of('render', .5)} p95 ${of('render', .95)}; draws p50 ${of('calls', .5)} p95 ${of('calls', .95)}; tris p50 ${of('tris', .5)} p95 ${of('tris', .95)}`
    + `\n next area started at x ${rows.find((r) => r.started)?.x.toFixed(0)}, ready at x ${rows.find((r) => r.ready)?.x.toFixed(0) ?? 'never'}; build-ahead total ${rows.reduce((sum, r) => sum + r.ahead, 0).toFixed(0)} ms`
    + `\n travel-cover frames ${rows.filter((r) => r.cover).length}; page errors ${errors.length} ${errors.slice(0, 2).join(' | ')}`);
});
