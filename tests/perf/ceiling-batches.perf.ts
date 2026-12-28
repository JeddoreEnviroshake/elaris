import { writeFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * A base's roof is drawn in shared batches. Each view is drawn twice in one JS
 * task, once with a model per panel (how it was before) and once batched, so
 * time and light stay fixed, and every pixel is compared. The two reach the
 * same position by different sums, so some pixels round the other way: mostly
 * one step of 255, and a few single dots at plank seams. The yardstick is the
 * old roof itself nudged by a hundred-thousandth of a tile, which changes about
 * three times as many. The last tests play the base: hiding, breaking, damaging
 * and upgrading panels, and a wrong picture that has to be caught.
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts ceiling-batches --project=desktop
 */
const isKnownBug = (message: string): boolean => message.includes("reading 'isReady'");

/** A 14 × 12 base: 168 panels over floors and outer walls. */
async function moveIn(page: Page, place: { area?: [number, number] | undefined; mixed: boolean; third: boolean }): Promise<void> {
  await page.evaluate(async (place) => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), state = world.state, r = g.__renderer3d;
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const { structureMaxHp } = await import('/src/simulation/gameplayCommands.ts' as string);
    state.player.hp = state.player.maxHp = 10_000; state.raiders = [];
    if (place.area) {
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      enterWorldArea(state, ...place.area); world.gridMovement.lastSafe = null; world.snapRenderPoseToState(); world.beginAreaTransition();
      for (let i = 0; i < 1200 && (i < 5 || world.transitioningArea || r.areaKey !== state.currentArea.key); i++) await new Promise(requestAnimationFrame);
    }
    const [x0, z0] = [56, 100], materials = ['wood', 'stone', 'thatch', 'metal'];
    state.resourceNodes = state.resourceNodes.filter((node: any) => node.x / 16 < x0 - 1 || node.x / 16 > x0 + 15 || node.y / 16 < z0 - 1 || node.y / 16 > z0 + 13);
    for (let x = 0; x < 14; x++) for (let z = 0; z < 12; z++) {
      const at = { tileX: x0 + x, tileY: z0 + z }, material = place.mixed ? materials[(Math.floor(x / 4) + Math.floor(z / 4)) % 4] : 'wood';
      const roof: any = { ...at, id: `roof-${x}-${z}`, definitionId: `${material}-ceiling`, ceilingLevel: 2, rotated: place.mixed && (x + z) % 5 === 0 };
      if (place.mixed && (x * 7 + z * 3) % 4 === 0) roof.hp = Math.max(1, Math.round(structureMaxHp(roof, state.gameBalance) * [.8, .4, .1][(x + z) % 3]!));
      state.buildings.push(roof, { ...at, id: `floor-${x}-${z}`, definitionId: 'wood-floor' });
      for (const [edge, on] of [['west', !x], ['east', x === 13], ['north', !z], ['south', z === 11 && x !== 6]] as const)
        if (on) for (const wallLevel of [0, 1]) state.buildings.push({ ...at, id: `wall-${x}-${z}-${edge}-${wallLevel}`, definitionId: 'wood-wall', boundaryEdge: edge, wallLevel });
    }
    Object.assign(state.player, { x: Math.round((x0 + 6.5) * 16), y: Math.round((z0 + 6.5) * 16) });
    world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
    view.setRequested('first-person'); view.setThirdPerson(place.third);
  }, place);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.entityVisuals.has('building:roof-13-11'), undefined, { timeout: 30_000 });
  await page.waitForTimeout(1000);
}

/** Stand a model per panel beside the batches, hidden, and hand back a switch between the two. */
async function addOldRoof(page: Page): Promise<number> {
  await page.evaluate(async () => {
    const g = globalThis as any, r = g.__renderer3d, art = r.constructionArt;
    const { placeConstruction } = await import('/src/three/constructionArt.ts' as string);
    const { player } = r.state, panels = r.state.buildings.filter((b: any) => b.definitionId.endsWith('-ceiling'));
    const old = r.world.group.clone(false); old.clear(); old.position.set(0, 0, 0); old.name = 'old-roof';
    for (const panel of panels) {
      const root = old.clone(false); placeConstruction(root, panel); root.add(art.create(panel));
      root.traverse((mesh: any) => { if (mesh.isMesh) art.effects.finishes.apply(mesh, panel.definitionId, r.structureWear(panel)); });
      root.userData.panel = panel; old.add(root);
    }
    r.scene.add(old);
    const batches = (): any[] => art.root.children.filter((mesh: any) => mesh.name.includes('-ceiling'));
    g.__roof = (batched: boolean, cutaway: boolean) => {
      old.visible = !batched;
      for (const root of old.children) root.visible = !cutaway || Math.hypot(root.position.x - player.x / 16, root.position.z - player.y / 16) > 2.5;
      for (const mesh of batches()) mesh.visible = batched && mesh.count > 0;
    };
    g.__roof(false, false);
  });
  await page.waitForTimeout(1500); // Both kinds compile and are given the hills.
  return page.evaluate(() => { (globalThis as any).__roof(true, false); return (globalThis as any).__renderer3d.scene.getObjectByName('old-roof').children.length; });
}

const PLACES: Array<{ name: string; area?: [number, number]; mixed: boolean; third: boolean }> = [
  { name: 'town, wood', mixed: false, third: false },
  { name: 'town, mixed and damaged', mixed: true, third: false },
  { name: 'town, third person', mixed: true, third: true },
  { name: 'hills, mixed and damaged', area: [0, -3], mixed: true, third: false },
];

interface Compared { draws: [number, number]; batches: number; off: number; far: number; most: number; nudgedOff: number; nudgedFar: number }

async function start(page: Page, mode: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', error => { if (!isKnownBug(error.message)) errors.push(error.message); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, `render=3d&graphics=${mode}`, 90_000);
  await waitForDebugHandles(page);
  return errors;
}

/** Look round the base from inside, outside and above, and compare the two roofs. */
async function compareRoofs(page: Page, info: TestInfo, mode: string, place: typeof PLACES[number]): Promise<Compared> {
  expect(await addOldRoof(page)).toBe(168);
  const result = await page.evaluate(async (third) => {
    const g = globalThis as any, r = g.__renderer3d, camera = r.activeCamera(), roof = g.__roof as (batched: boolean, cutaway: boolean) => void;
    const gl = r.renderer.getContext() as WebGL2RenderingContext;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, shadows = r.renderer.shadowMap;
    const position = camera.position.clone(), turned = camera.quaternion.clone(), ground = r.terrainRelief.heightAt(62.5, 106.5);
    gl.getError();
    const single = r.scene.getObjectByName('old-roof');
    const draw = (batched: boolean, pixels: Uint8Array, nudge = 0): number => {
      roof(batched, third); single.position.set(nudge, nudge, nudge); single.updateMatrixWorld(true); shadows.needsUpdate = true;
      r.finish.render(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return r.finish.stats.drawCalls;
    };
    const [a, b, c] = [0, 0, 0].map(() => new Uint8Array(w * h * 4)) as [Uint8Array, Uint8Array, Uint8Array];
    const compare = (one: Uint8Array, two: Uint8Array): { off: number; far: number; most: number } => {
      let off = 0, far = 0, most = 0;
      for (let i = 0; i < one.length; i += 4) {
        const d = Math.max(Math.abs(one[i]! - two[i]!), Math.abs(one[i + 1]! - two[i + 1]!), Math.abs(one[i + 2]! - two[i + 2]!));
        if (d) off++; if (d > 1) far++; if (d > most) most = d;
      }
      return { off, far, most };
    };
    const spots: Record<string, [number, number, number]> = third ? { behind: position.toArray() } : {
      middle: [62.5, 1.6, 106.5], corner: [57, 1.6, 101], door: [62.5, 1.6, 114], side: [47, 1.6, 104], above: [50, 9, 118], overhead: [63, 12, 107],
    };
    const out: Array<{ view: string; old: number; now: number; off: number; far: number; most: number; nudgeOff: number; nudgeFar: number; noise: number }> = [];
    let picture = '', worst = -1;
    for (const [name, [x, y, z]] of Object.entries(spots)) for (const pitch of [-60, -10, 35]) for (const yaw of [0, 90, 180, 270]) {
      camera.position.set(x, third ? y : y + ground, z);
      camera.rotation.set(pitch * Math.PI / 180, (yaw + 20) * Math.PI / 180, 0, 'YXZ'); camera.updateMatrixWorld();
      r.world.terrainVisibility.update(camera, r.world.origin, r.performanceMode);
      draw(false, a); // Settles whatever a new view uploads or dresses.
      const old = draw(false, a), now = draw(true, b), change = compare(a, b);
      draw(false, c); const noise = compare(a, c).off;
      draw(false, c, 1e-5); const nudge = compare(a, c);
      out.push({ view: `${name} ${pitch}/${yaw}`, old, now, ...change, nudgeOff: nudge.off, nudgeFar: nudge.far, noise });
      if (change.far <= worst) continue;
      worst = change.far;
      // Batched view, dimmed, with one-step pixels blue and larger ones red.
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = canvas.getContext('2d')!, image = pen.createImageData(w, h);
      const spots: Array<[number, number]> = [];
      for (let i = 0; i < a.length; i += 4) {
        const to = ((h - 1 - Math.floor(i / 4 / w)) * w + (i / 4) % w) * 4;
        const d = Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!));
        image.data.set(d ? [60, 90, 255, 255] : [b[i]! * .6, b[i + 1]! * .6, b[i + 2]! * .6, 255], to);
        if (d > 1) spots.push([(to / 4) % w, Math.floor(to / 4 / w)]);
      }
      pen.putImageData(image, 0, 0); pen.strokeStyle = 'red';
      for (const [x, y] of spots) pen.strokeRect(x - 3, y - 3, 7, 7);
      picture = canvas.toDataURL('image/png');
    }
    const error = gl.getError();
    camera.position.copy(position); camera.quaternion.copy(turned); camera.updateMatrixWorld(); roof(true, third);
    return { out, picture, error, pixels: w * h, ceilings: r.constructionArt.root.children.filter((mesh: any) => mesh.name.includes('-ceiling')).length };
  }, place.third);
  const { out } = result, sum = (key: 'old' | 'now' | 'off' | 'far' | 'nudgeOff' | 'nudgeFar' | 'noise') => out.reduce((total, view) => total + view[key], 0);
  const compared: Compared = { draws: [Math.round(sum('old') / out.length), Math.round(sum('now') / out.length)], batches: result.ceilings,
    off: sum('off'), far: sum('far'), most: Math.max(...out.map(view => view.most)), nudgedOff: sum('nudgeOff'), nudgedFar: sum('nudgeFar') };
  console.log(`${mode} | ${place.name} | ${out.length} views of ${result.pixels} px | ${result.ceilings} roof batches | draws ${compared.draws.join(' → ')} | pixels changed ${compared.off}, by more than a step ${compared.far} | old roof nudged: ${compared.nudgedOff}, ${compared.nudgedFar} | redrawn: ${sum('noise')}`);
  writeFileSync(info.outputPath('changed.png'), Buffer.from(result.picture.split(',')[1]!, 'base64'));
  expect(result.error).toBe(0);
  return compared;
}

for (const mode of ['quality', 'performance']) for (const place of PLACES) {
  test(`a batched roof looks the same: ${place.name}, ${mode}`, async ({ page }, info) => {
    const errors = await start(page, mode);
    await moveIn(page, place);
    await page.screenshot({ path: info.outputPath('played.png'), scale: 'css' });
    const compared = await compareRoofs(page, info, mode, place);
    expect.soft(compared.off).toBeLessThan(compared.nudgedOff);
    expect.soft(compared.far).toBeLessThan(compared.nudgedFar);
    expect.soft(compared.draws[1]).toBeLessThan(compared.draws[0]);
    // One kind of panel spans four cells here.
    if (!place.mixed) expect(compared.batches).toBeLessThanOrEqual(4);
    expect(errors).toEqual([]);
  });
}

test('the comparison catches a shifted grain', async ({ page }, info) => {
  await page.route('**/src/three/buildingFinishes.ts*', async route => {
    const response = await route.fetch(), body = await response.text(), find = '"ceiling" ? 0 : 1';
    expect(body).toContain(find);
    await route.fulfill({ response, body: body.replace(find, '"ceiling" ? 1 : 1') });
  });
  await start(page, 'performance'); await moveIn(page, PLACES[0]!);
  const compared = await compareRoofs(page, info, 'performance', PLACES[0]!);
  expect(compared.far).toBeGreaterThan(compared.nudgedFar * 20);
});

test('panels hide, break, wear, upgrade and stop the camera as they did', async ({ page }) => {
  const errors = await start(page, 'quality');
  await moveIn(page, { mixed: false, third: true });
  const result = await page.evaluate(async () => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), state = world.state, r = g.__renderer3d, art = r.constructionArt;
    const { damageStructure } = await import('/src/simulation/gameplayCommands.ts' as string);
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    const frames = async (count: number): Promise<void> => { for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame); };
    const matrix = r.camera.matrixWorld.clone();
    /** Tiles with a panel on screen, by kind and wear. */
    const drawn = (): Record<string, string> => {
      const tiles: Record<string, string> = {};
      for (const mesh of art.root.children) if (mesh.visible && mesh.name.includes('-ceiling')) for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix); tiles[`${Math.floor(matrix.elements[12])},${Math.floor(matrix.elements[14])}`] = mesh.name.slice('construction.instances.'.length).split(':')[0];
      }
      return tiles;
    };
    const until = async (done: () => boolean): Promise<boolean> => { for (let i = 0; i < 240; i++) { if (done()) return true; await frames(1); } return false; };
    const roofs = (): any[] => state.buildings.filter((b: any) => b.definitionId.endsWith('-ceiling'));
    const wrongHiding: string[] = [];
    // Walk across the base: only the panels within 2.5 tiles may be missing.
    for (let step = 0; step < 24; step++) {
      state.player.x = (57.5 + step / 2) * 16; state.player.y = (101.5 + step / 3) * 16; world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      await frames(3); await until(() => !r.world.entitySync);
      const seen = drawn(), at = r.playerRoot.position;
      for (const b of roofs()) {
        const away = Math.hypot(b.tileX + .5 - at.x, b.tileY + .5 - at.z);
        if (Math.abs(away - 2.5) > .02 && !!seen[`${b.tileX},${b.tileY}`] !== away > 2.5) wrongHiding.push(`${step}: ${b.id} ${away.toFixed(2)}`);
      }
    }
    // The camera behind the player is stopped by the same roof, from every side.
    const { placeConstruction } = await import('/src/three/constructionArt.ts' as string);
    const reachable = r.world.group.clone(false); reachable.clear(); reachable.position.set(0, 0, 0);
    const at = r.playerRoot.position, seen = drawn();
    for (const b of roofs()) { if (!seen[`${b.tileX},${b.tileY}`]) continue; const root = reachable.clone(false); placeConstruction(root, b); root.add(art.create(b)); reachable.add(root); }
    reachable.updateMatrixWorld(true); art.root.updateMatrixWorld(true);
    const near = art.ceilingsNear, clearance: Array<[number, number]> = [];
    for (const pitch of [-70, -50, -30, -15, 0, 20]) for (let yaw = 0; yaw < 360; yaw += 15) for (const height of [1.2, 1.9]) {
      const pivot = { x: at.x, y: r.terrainRelief.heightAt(at.x, at.z) + height, z: at.z };
      const now = r.thirdPersonClearance(pivot, yaw, pitch);
      art.ceilingsNear = () => [reachable]; const before = r.thirdPersonClearance(pivot, yaw, pitch); art.ceilingsNear = near;
      clearance.push([before, now]);
    }
    const zoom = view.thirdPersonZoom;
    view.setThirdPerson(false); const whole = await until(() => Object.keys(drawn()).length === 168);
    // Wear, breaking, upgrading and building, through the game's own loop.
    const of = (id: string): string | undefined => { const [, x, z] = id.split('-').map(Number); return drawn()[`${56 + x!},${100 + z!}`]; };
    damageStructure(state, 'roof-3-3', 1); const worn = await until(() => !!of('roof-3-3')?.startsWith('wood-ceiling-wear'));
    damageStructure(state, 'roof-9-9', 99_999); const gone = await until(() => !of('roof-9-9')); const debris = art.effects.pieces.count;
    const left = Object.keys(drawn()).length;
    const kept = [...art.root.children].filter((mesh: any) => mesh.name.includes('wood-wall')).map((mesh: any) => mesh.instanceMatrix.version);
    state.buildings.find((b: any) => b.id === 'roof-5-5').definitionId = 'stone-ceiling'; const upgraded = await until(() => of('roof-5-5') === 'stone-ceiling');
    state.buildings.push({ ...state.buildings.find((b: any) => b.id === 'roof-1-1'), id: 'roof-9-9', tileX: 65, tileY: 109 }); const rebuilt = await until(() => of('roof-9-9') === 'wood-ceiling');
    const walls = [...art.root.children].filter((mesh: any) => mesh.name.includes('wood-wall')).map((mesh: any) => mesh.instanceMatrix.version);
    return { wrongHiding, clearance, zoom, whole, worn, gone, debris, left, upgraded, rebuilt, wallsLeftAlone: JSON.stringify(kept) === JSON.stringify(walls) };
  });
  const { clearance, zoom, ...rest } = result, stopped = clearance.filter(([before]) => before < zoom - .01).length;
  console.log(`camera: ${clearance.length} directions, ${stopped} stopped short; ${JSON.stringify(rest)}`);
  expect(result.wrongHiding).toEqual([]);
  for (const [before, now] of clearance) expect(now).toBeCloseTo(before, 3);
  expect(stopped).toBeGreaterThan(10);
  expect(rest).toMatchObject({ whole: true, worn: true, gone: true, left: 167, upgraded: true, rebuilt: true, wallsLeftAlone: true });
  expect(errors).toEqual([]);
});
