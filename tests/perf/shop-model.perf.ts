import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * A Blender shop against the kit-built one it replaces, in the real town, in
 * each state of its life: whole, ruined after the fall, rebuilt by the town.
 * MODE=look writes tmp/<shop>/<state>-<old|new>.png (six views each);
 * MODE=cost (default) counts and times it. KINDS=old,new and STATES pick a subset.
 */
const SHOP = process.env.SHOP ?? 'market';
const OUT = process.env.PASS ? `tmp/realism/${process.env.PASS}` : `tmp/${SHOP}`;
const MODE = process.env.MODE ?? 'cost';
const KINDS = (process.env.KINDS ?? 'old,new').split(',');
const STATES = (process.env.STATES ?? 'whole,ruined,rebuilt').split(',');
/** Player tile, yaw (0 north, 180 south, more turns toward east) and pitch. */
const VIEWS: Record<string, [number, number, number, number][]> = {
  market: [[79.6, 85.0, 200, 5], [82.2, 88.4, 178, 6], [89.0, 87.6, 140, 4], [79.4, 90.4, 192, 2], [88.2, 98.4, 46, 6], [82.0, 96.3, 8, 4]],
  weaponsmith: [[80.6, 84.8, 34, 12], [75.7, 85.6, 0, 12], [70.8, 84.6, 328, 12], [73.9, 82.6, 6, 4], [81.8, 71.0, 136, 11], [76.0, 78.5, 326, 12]],
  church: [[70.6, 86.0, 20, 14], [66.0, 85.4, 0, 14], [60.6, 84.4, 326, 14], [64.6, 79.6, 346, 14], [72.4, 63.6, 146, 14], [66.4, 73.6, 0, 12]],
  'magic-shop': [[104.2, 87.0, 24, 14], [99.0, 86.6, 0, 14], [93.4, 85.8, 324, 14], [97.4, 81.4, 346, 14], [106.0, 65.0, 146, 14], [100.0, 78.4, 0, 14]],
  armoury: [[94.6, 82.0, 24, 12], [89.4, 81.6, 0, 12], [84.0, 80.8, 324, 12], [87.6, 78.6, 346, 10], [96.4, 61.4, 146, 12], [89.4, 73.2, 0, 12]],
  arena: [[76.8, 91.4, 158, 4], [72.0, 94.4, 180, 14], [66.2, 94.6, 222, 10], [72.0, 99.3, 180, 6], [82.4, 109.6, 52, 6], [76.4, 102.6, 122, 8]],
  street: [[93, 84.6, 180, 6], [88.2, 86.6, 222, 10], [97.6, 86.6, 212, 16], [86, 97.6, 180, 6], [79.2, 99.4, 222, 2], [77.2, 88.6, 128, 14]],
  tavern: [[74.6, 83.4, 148, 12], [69.0, 82.6, 180, 11], [65.4, 84.0, 212, 12], [71.4, 86.4, 158, 8], [74.6, 97.0, 42, 10], [70.6, 90.6, 62, 5]],
};

async function place(page: Page, state: string, kind: string): Promise<void> {
  await page.evaluate(async ({ shop, state, kind }) => {
    const g = globalThis as any, renderer = g.__renderer3d, world = g.__game.scene.getScene('world');
    const { civicBuilding, civicBuildingTotalLays } = await import('/src/content/civicBuild.ts' as string);
    const url = new URL(location.href); url.searchParams.set('shopModels', kind === 'old' ? '0' : '1'); history.replaceState(null, '', url);
    world.state.player.level = state === 'whole' ? 1 : 8;
    // The homes and stalls stand or fall with the Tavern and the Market.
    for (const id of shop === 'street' ? ['tavern', 'market'] : [shop]) world.state.civic.lays[id] = state === 'rebuilt' ? civicBuildingTotalLays(civicBuilding(id)) : 0;
    renderer.rebuildWorld();
  }, { shop: SHOP, state, kind });
  await page.waitForFunction((shop) => { if (shop === 'street') return !!(globalThis as any).__renderer3d.scene.getObjectByName('elaris.districts'); const ready = (globalThis as any).__renderer3d.scene.getObjectByName(`town.${shop}`)?.userData; return ready?.quaterniusReady || ready?.entranceForgeReady || (shop === 'arena' && ready?.visualStyle); }, SHOP, { timeout: 30_000 });
  await page.waitForTimeout(1_200);
}

async function stand(page: Page, [x, z, yaw, pitch]: [number, number, number, number]): Promise<void> {
  await page.evaluate(async ({ x, z, yaw, pitch }) => {
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const world = (globalThis as any).__game.scene.getScene('world');
    view.setRequested('first-person'); view.setThirdPerson(false);
    Object.assign(world.state.player, { x: x * 16, y: z * 16 }); world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
    view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch;
    for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame);
  }, { x, z, yaw, pitch });
}

test(`the ${SHOP} in the town`, async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (message) => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID|did not load/.test(message.text())) errors.push(message.text()); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  await page.evaluate(async () => { const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string); graphicsSettings.set('quality'); });
  mkdirSync(OUT, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const quantile = (values: number[], q: number) => +[...values].sort((a, b) => a - b)[Math.floor(values.length * q)]!.toFixed(1);
  for (const state of STATES) for (const kind of KINDS) {
    if (MODE === 'cost') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await place(page, state, kind);
    if (MODE === 'look') {
      const shots: string[] = [];
      for (const view of VIEWS[SHOP]!) {
        await stand(page, view);
        shots.push(await page.evaluate(() => new Promise<string>((resolve) => {
          const renderer = (globalThis as any).__renderer3d, finish = renderer.finish, own = Object.hasOwn(finish, 'render'), render = finish.render;
          finish.render = function (...args: unknown[]) {
            render.apply(this, args); if (own) finish.render = render; else delete finish.render;
            const source = renderer.renderer.domElement, copy = document.createElement('canvas'); copy.width = 800; copy.height = 500;
            const h = Math.min(source.height, source.width * .625), w = h * 1.6;
            copy.getContext('2d')!.drawImage(source, (source.width - w) / 2, (source.height - h) / 2, w, h, 0, 0, 800, 500); resolve(copy.toDataURL('image/png'));
          };
        })));
      }
      const sheet = await page.evaluate(async (images) => {
        const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 1500;
        for (const [i, source] of images.entries()) { const image = new Image(); image.src = source; await image.decode(); canvas.getContext('2d')!.drawImage(image, i % 2 * 800, Math.floor(i / 2) * 500); }
        return canvas.toDataURL('image/png');
      }, shots);
      writeFileSync(`${OUT}/${state}-${kind}.png`, Buffer.from(sheet.split(',')[1]!, 'base64'));
      continue;
    }
    await stand(page, VIEWS[SHOP]![1]!);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const result = await page.evaluate(async (shop) => {
      const renderer = (globalThis as any).__renderer3d, three = renderer.renderer, roots: any[] = [];
      // The street set shares its old mesh with the lamps and benches, so both are weighed with them.
      renderer.scene.traverse((o: any) => { if (shop === 'street' ? /^elaris\.(districts|lanterns|street\.\w+)$/.test(o.name) : o.name === `town.${shop}`) roots.push(o); });
      let objects = 0, triangles = 0; const materials = new Set(), textures = new Set();
      for (const root of roots) root.traverse((o: any) => { objects++; if (!o.isMesh || !o.visible) return; const m = o.material; materials.add(m); for (const v of Object.values(m) as any[]) if (v?.isTexture) textures.add(v);
        triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
      const finish = renderer.finish, own = Object.hasOwn(finish, 'render'), render = finish.render; let times: number[] = [], calls = 0;
      finish.render = function (...args: unknown[]) { three.info.autoReset = false; three.info.reset(); const t = performance.now(); render.apply(this, args); times.push(performance.now() - t); calls = Math.max(calls, three.info.render.calls); three.info.autoReset = true; };
      const sample = async (shown: boolean) => { for (const root of roots) root.visible = shown; for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame); times = []; calls = 0; for (let i = 0; i < 45; i++) await new Promise(requestAnimationFrame); return { times, calls }; };
      const on: number[] = [], off: number[] = [], gaps: number[] = [], middle = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!; let callsOn = 0, callsOff = 0;
      for (let round = 0; round < 6; round++) for (const shown of round % 2 ? [true, false] : [false, true]) { const s = await sample(shown); gaps[round] = (gaps[round] ?? 0) + (shown ? 1 : -1) * middle(s.times); if (shown) { on.push(...s.times); callsOn = s.calls; } else { off.push(...s.times); callsOff = s.calls; } }
      for (const root of roots) root.visible = true; if (own) finish.render = render; else delete finish.render;
      return { objects, triangles, materials: materials.size, textures: textures.size, draws: callsOn - callsOff, on, off, gaps };
    }, SHOP);
    console.log(info.project.name, state, kind, 'objects', result.objects, 'materials', result.materials, 'maps', result.textures, 'triangles', result.triangles, 'draws', result.draws,
      'render p50 without/with', quantile(result.off, .5), quantile(result.on, .5), 'p95', quantile(result.off, .95), quantile(result.on, .95), 'added per round', result.gaps.map((v) => +v.toFixed(1)).sort((a, b) => a - b).join(' '));
  }
  expect(errors).toEqual([]);
});
