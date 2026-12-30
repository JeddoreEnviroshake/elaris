import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * One live raider against a standing player, through the real simulation.
 * KIND=poacher ... --project=desktop. Frames at each blow land in tmp/<kind>/fight.png.
 */
const KIND = process.env.KIND ?? 'poacher';

test(`a live ${KIND} shows every blow it lands`, async ({ page }) => {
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
  }, 'quality');
  await page.waitForFunction(() => {
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(1_500);
  const result = await page.evaluate(async (kindId) => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.look.yawDegrees = 270; firstPersonView.look.pitchDegrees = -12;
    const g = globalThis as any, renderer = g.__renderer3d, scene = g.__game.scene.getScene('world'), { state } = scene;
    state.wildCreatures = []; state.player.hp = state.player.maxHp = 10_000;
    state.raiders = [{ id: 'fighter', kindId, x: Math.round(state.player.x + 5 * 16), y: Math.round(state.player.y), hp: 9_000, maxHp: 9_000, level: 1,
      targetBuildingId: null, nextAttackTick: 0, roaming: true, homeX: Math.round(state.player.x), homeY: Math.round(state.player.y) }];
    const log: { tick: number; motion: string; progress: number; hp: number }[] = [], shots: HTMLCanvasElement[] = [];
    let last = { motion: '', progress: 0 }, watched: any = null, wanted = kindId === 'spitter' ? [0, .5, .8, .95, -1] : [0, .5, .8, .95, 1, -1];
    const render = renderer.finish.render;
    renderer.finish.render = function () {
      render.call(this);
      log.push({ tick: state.tick, ...last, hp: state.player.hp });
      // The second blow on: raise, peak, fall, contact, then whatever follows.
      const want = wanted[0], ready = kindId === 'spitter' || log.some((entry) => entry.hp < 10_000);
      if (want === undefined || !ready || !(want === -1 ? last.motion !== 'windup' : last.motion === 'windup' && last.progress >= want && (want === 1 || last.progress < 1))) return;
      wanted.shift();
      const source = renderer.renderer.domElement as HTMLCanvasElement, copy = document.createElement('canvas');
      copy.width = 480; copy.height = 480; const side = Math.min(source.width, source.height);
      copy.getContext('2d')!.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, 480, 480); shots.push(copy);
    };
    const until = performance.now() + 18_000;
    while (performance.now() < until && wanted.length) {
      const rig = renderer.raiderVisuals.get('fighter')?.rig;
      if (rig && rig !== watched) {
        watched = rig; const animate = rig.animate;
        rig.animate = (time: number, motion: string, reduced: boolean, progress = 0) => { last = { motion, progress }; animate.call(rig, time, motion, reduced, progress); };
      }
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
    const sheet = document.createElement('canvas'); sheet.width = 480 * Math.max(1, shots.length); sheet.height = 480;
    shots.forEach((shot, i) => sheet.getContext('2d')!.drawImage(shot, i * 480, 0));
    const blows = log.flatMap((entry, i) => i && entry.hp < log[i - 1]!.hp ? [{ tick: entry.tick, before: log[i - 1]!, at: entry }] : []);
    return { png: sheet.toDataURL('image/png'), blows, shots: shots.length, motions: [...new Set(log.map(entry => entry.motion))] };
  }, KIND);
  mkdirSync(`tmp/${KIND}`, { recursive: true });
  writeFileSync(`tmp/${KIND}/fight.png`, Buffer.from(result.png.split(',')[1]!, 'base64'));
  console.log(JSON.stringify({ blows: result.blows, shots: result.shots, motions: result.motions }));
  expect(errors).toEqual([]);
  // Shards only fly on raid nights, so here a Spitter is checked for its swell and spit alone.
  if (KIND === 'spitter') { expect(result.shots).toBe(5); expect(result.motions).toEqual(expect.arrayContaining(['windup', 'open'])); return; }
  expect(result.blows.length).toBeGreaterThan(1);
  // A frame can straddle the impact tick, so the drawing may be one tick behind.
  for (const blow of result.blows) expect(blow.at.motion, `blow at ${blow.tick}`).toBe('windup');
  for (const blow of result.blows.slice(1)) expect(blow.before.progress, `raise before ${blow.tick}`).toBeGreaterThan(.8);
});
