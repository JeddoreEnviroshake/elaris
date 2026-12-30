import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/** One creature wild, following and ridden in the real game. KIND=snarlfox; pictures land in tmp/<kind>/life.png. */
const KIND = process.env.KIND ?? 'snarlfox';

test(`a live ${KIND} wanders, fights, follows and carries a rider`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => {
    const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
    graphicsSettings.set('quality');
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, 1, 0);
    scene.state.player.x = 60 * 16 + 8; scene.state.player.y = 80 * 16 + 8;
    scene.snapRenderPoseToState(); scene.beginAreaTransition();
  });
  await page.waitForFunction(() => {
    const g = globalThis as any, scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
  await page.waitForTimeout(1_500);
  const result = await page.evaluate(async (speciesId) => {
    const { firstPersonView } = await import('/src/three/firstPersonView.ts' as string);
    firstPersonView.look.yawDegrees = 270; firstPersonView.look.pitchDegrees = -12;
    const { signatureCompanionAbility } = await import('/src/content/companionAbilities.ts' as string);
    const g = globalThis as any, renderer = g.__renderer3d, { state } = g.__game.scene.getScene('world');
    const shots: HTMLCanvasElement[] = [], kinds: string[] = [];
    let want: (() => boolean) | null = null, taken: (() => void) | null = null;
    const render = renderer.finish.render;
    renderer.finish.render = function () {
      render.call(this);
      if (!want?.()) return;
      want = null;
      const source = renderer.renderer.domElement as HTMLCanvasElement, copy = document.createElement('canvas'), side = Math.min(source.width, source.height);
      copy.width = copy.height = 480;
      copy.getContext('2d')!.drawImage(source, (source.width - side) / 2, (source.height - side) / 2, side, side, 0, 0, 480, 480); shots.push(copy); taken?.();
    };
    const shoot = (label: string, ready: () => boolean) => new Promise<void>((resolve) => {
      const timer = setTimeout(() => { want = null; kinds.push(`${label}: missed`); resolve(); }, 6_000);
      want = ready; taken = () => { clearTimeout(timer); kinds.push(label); resolve(); };
    });
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    const rigOf = (id: string) => renderer.creatureRigs.get(id)?.rig ?? renderer.creatureRigs.get(id);
    const tile = 16, px = state.player.x, py = state.player.y;
    state.raiders = []; state.player.hp = state.player.maxHp = 10_000;
    const wild = (id: string, dx: number, dy: number, more = {}) => ({ id, speciesId, x: Math.round(px + dx * tile), y: Math.round(py + dy * tile), homeX: Math.round(px + dx * tile), homeY: Math.round(py + dy * tile),
      hp: 9_000, maxHp: 9_000, level: 1, aggroUntilTick: 0, fleeUntilTick: 0, captureBonusBps: 0, encounterCooldownUntilTick: 0, nextAttackTick: state.tick + 9_999, ...more });
    state.wildCreatures = [wild('calm', 3, 0), wild('back', 5, -1.6), wild('off', 7, 1.5)];
    await wait(900); await shoot('calm', () => true);
    state.wildCreatures = [wild('foe', 2.2, 0, { aggroUntilTick: state.tick + 9_999, nextAttackTick: 0 })];
    await wait(500);
    const motion = () => rigOf('foe')?.root.userData.animationMotion;
    let began = 0;
    await shoot('attack', () => { if (motion() !== 'attack') { began = 0; return false; } began ||= performance.now(); return performance.now() - began > 200; });
    const fight = motion();
    state.wildCreatures = [];
    state.ownedCreatures = [{ id: 'pal', speciesId, name: 'Pal', role: 'follow', assignment: null, worksiteId: null, nextWorkTick: 0, bondXp: 0, encounterCooldownUntilTick: 0, selectedBattleAbilityId: signatureCompanionAbility(speciesId) }];
    await wait(900);
    const riding = !!renderer.mountRig, followers = renderer.followerRigs.size;
    // From outside: over the shoulder, to see the saddle and the rider.
    // Followers trail about three tiles behind, so the camera backs off past them; mounts are seen close.
    firstPersonView.setThirdPerson(true); firstPersonView.look.pitchDegrees = -14;
    firstPersonView.setThirdPersonZoom(riding ? 4 : 9);
    await wait(500); await shoot('companion', () => true);
    // Swing round and shoot before it falls back in behind.
    firstPersonView.look.yawDegrees = riding ? 180 : 130; firstPersonView.setThirdPersonZoom(3.4);
    await wait(riding ? 60 : 130); await shoot('companion side', () => true);
    const sheet = document.createElement('canvas'); sheet.width = 480 * shots.length; sheet.height = 480;
    shots.forEach((shot, i) => sheet.getContext('2d')!.drawImage(shot, i * 480, 0));
    const blender = (rig: any) => !!rig?.root.getObjectByName(`${speciesId}-far`);
    return { png: sheet.toDataURL('image/png'), kinds, fight, riding, followers, blender: blender(renderer.mountRig ?? [...renderer.followerRigs.values()][0]) };
  }, KIND);
  mkdirSync(`tmp/${KIND}`, { recursive: true });
  writeFileSync(`tmp/${KIND}/life.png`, Buffer.from(result.png.split(',')[1]!, 'base64'));
  console.log(JSON.stringify({ ...result, png: undefined }));
  expect(errors).toEqual([]);
  expect(result.kinds).toEqual(['calm', 'attack', 'companion', 'companion side']);
  expect(result.riding || result.followers > 0).toBe(true);
  expect(result.blender).toBe(true);
});
