import { writeFileSync } from 'node:fs';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * Harvestable plants and berry bushes are drawn in shared batches that sway in
 * the shader. Each view is drawn twice in one JS task, with a model per plant
 * (how it was before) and batched, at the same moment of the swing, and every
 * pixel is compared. As with ceilings, the two reach the same position by
 * different sums, so some pixels round the other way; the yardstick is the old
 * plants themselves nudged by a hundred-thousandth of a tile. The last tests
 * pick and regrow plants, walk, and check that a wrong sway is caught.
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts plant-batches --project=desktop
 */
const isKnownBug = (message: string): boolean => message.includes("reading 'isReady'");

interface Place { name: string; area?: [number, number] }
const PLACES: Place[] = [{ name: 'Elaris' }, { name: 'Verdant Reach', area: [1, 0] }, { name: 'western thicket', area: [-1, 0] }, { name: 'forest hills', area: [2, 2] }];

async function start(page: Page, mode: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', error => { if (!isKnownBug(error.message)) errors.push(error.message); });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, `render=3d&graphics=${mode}`, 90_000);
  await waitForDebugHandles(page);
  return errors;
}

/** Stand where the most plants and bushes are close together. */
async function arrive(page: Page, place: Place): Promise<void> {
  await page.evaluate(async (area) => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), state = world.state, r = g.__renderer3d;
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    state.player.hp = state.player.maxHp = 10_000; state.raiders = [];
    if (area) {
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      enterWorldArea(state, ...area); world.gridMovement.lastSafe = null; world.snapRenderPoseToState(); world.beginAreaTransition();
      for (let i = 0; i < 1200 && (i < 5 || world.transitioningArea || r.areaKey !== state.currentArea.key); i++) await new Promise(requestAnimationFrame);
    }
    const green = state.resourceNodes.filter((node: any) => node.kind === 'plant' || node.kind === 'berry-bush');
    // Every fifth one has been picked.
    green.forEach((node: any, i: number) => { if (i % 5 === 2) node.hp = 0; });
    const near = (at: any): number => green.reduce((sum: number, node: any) => sum + 1 / (4 + Math.hypot(node.x - at.x, node.y - at.y) / 16), 0);
    const best = green.reduce((a: any, b: any) => near(b) > near(a) ? b : a);
    Object.assign(state.player, { x: best.x + 24, y: best.y + 40 });
    world.gridMovement.lastSafe = null; world.snapRenderPoseToState(); view.setRequested('first-person'); view.setThirdPerson(false);
  }, place.area);
  await page.waitForTimeout(1500);
}

/** The old plants, beside the batches: one model each under a root that tilts. */
async function addOldPlants(page: Page): Promise<{ plants: number; bushes: number; stubs: number; missing: number }> {
  const counts = await page.evaluate(async () => {
    const g = globalThis as any, r = g.__renderer3d, { plants } = r.world, group = (): any => { const made = r.world.group.clone(false); made.clear(); made.position.set(0, 0, 0); made.visible = true; return made; };
    const old = group(); old.name = 'old-plants';
    const nodes = r.state.resourceNodes.filter((node: any) => (node.kind === 'plant' || node.kind === 'berry-bush') && r.entityVisuals.has(`resource:${node.id}`));
    const berries = r.plantArt.berries, [stub] = r.plantArt.parts('cut');
    /** An ordinary mesh with the part's looks and none of the batch's sway. */
    const plain = (part: any): any => {
      const mesh = r.world.reliefGround.clone(false); mesh.userData = { sharedModelGeometry: true, sharedModelTextures: true };
      mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.name = part.name; mesh.visible = true; mesh.frustumCulled = true; mesh.renderOrder = 0;
      mesh.geometry = part.geometry; mesh.material = part.material.clone(); mesh.castShadow = true; mesh.receiveShadow = part.receiveShadow; mesh.customDepthMaterial = undefined;
      return mesh;
    };
    for (const node of nodes) {
      const root = group(); root.position.set(node.x / 16, 0, node.y / 16);
      if (node.hp <= 0) root.add(plain(stub));
      else {
        const model = await r.models.instantiate(node.kind === 'plant' ? 'entrance.fern' : 'entrance.bush', { targetHeight: .88 });
        model.rotation.y = node.y * .01; root.add(model);
        if (node.kind === 'berry-bush') root.add(plain(berries));
      }
      old.add(root);
    }
    r.scene.add(old);
    g.__plants = (batched: boolean, phase: number, nudge = 0) => {
      const sway = r.plantArt.sway.value; sway.set(phase, .025);
      old.visible = !batched; plants.root.visible = batched;
      if (batched) return;
      old.position.set(nudge, nudge, nudge);
      for (const root of old.children) root.rotation.z = Math.sin(phase + root.position.x * .7 + root.position.z * .4) * .025;
      old.updateMatrixWorld(true);
    };
    g.__plants(false, 0); r.finish.render(); g.__plants(true, 0);
    const drawn = (name: string): number => plants.root.children.filter((mesh: any) => mesh.name === name).reduce((sum: number, mesh: any) => sum + mesh.count, 0);
    const live = nodes.filter((node: any) => node.hp > 0), bushes = live.filter((node: any) => node.kind === 'berry-bush').length;
    return { plants: live.length - bushes, bushes, stubs: nodes.length - live.length,
      missing: nodes.length - plants.models - drawn('plant.stub') + bushes - drawn('berries.fruit-and-calyxes') };
  });
  await page.waitForTimeout(1500); // The old ones compile and are given the hills.
  return counts;
}

interface Compared { draws: [number, number]; triangles: [number, number]; off: number; far: number; nudgedOff: number; nudgedFar: number; views: number }

async function comparePlants(page: Page, info: TestInfo, mode: string, name: string): Promise<Compared> {
  const counts = await addOldPlants(page);
  expect(counts.missing).toBe(0);
  const result = await page.evaluate(async () => {
    const g = globalThis as any, r = g.__renderer3d, camera = r.activeCamera(), plants = g.__plants as (batched: boolean, phase: number, nudge?: number) => void;
    const gl = r.renderer.getContext() as WebGL2RenderingContext;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl, shadows = r.renderer.shadowMap;
    const position = camera.position.clone(), turned = camera.quaternion.clone();
    gl.getError();
    const draw = (batched: boolean, phase: number, pixels: Uint8Array, nudge = 0): { calls: number; triangles: number } => {
      plants(batched, phase, nudge); shadows.needsUpdate = true;
      r.finish.render(); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { calls: r.finish.stats.drawCalls, triangles: r.finish.stats.triangles };
    };
    const [a, b, c] = [0, 0, 0].map(() => new Uint8Array(w * h * 4)) as [Uint8Array, Uint8Array, Uint8Array];
    const compare = (one: Uint8Array, two: Uint8Array): { off: number; far: number } => {
      let off = 0, far = 0;
      for (let i = 0; i < one.length; i += 4) {
        const d = Math.max(Math.abs(one[i]! - two[i]!), Math.abs(one[i + 1]! - two[i + 1]!), Math.abs(one[i + 2]! - two[i + 2]!));
        if (d) off++; if (d > 1) far++;
      }
      return { off, far };
    };
    const out = { draws: [0, 0] as [number, number], triangles: [0, 0] as [number, number], off: 0, far: 0, nudgedOff: 0, nudgedFar: 0, noise: 0, views: 0, picture: '' }; let worst = -1;
    for (const lift of [0, 7]) for (let turn = 0; turn < 8; turn++) {
      const phase = turn * 2.1 + lift;
      camera.position.copy(position); camera.position.y += lift;
      camera.rotation.set(lift ? -.55 : -.12, turn * Math.PI / 4 + .2, 0, 'YXZ'); camera.updateMatrixWorld();
      r.world.terrainVisibility.update(camera, r.world.origin, r.performanceMode);
      draw(false, phase, a); // Settles whatever a new view uploads or dresses.
      const old = draw(false, phase, a), now = draw(true, phase, b), change = compare(a, b);
      draw(false, phase, c); out.noise += compare(a, c).off;
      draw(false, phase, c, 1e-5); const nudge = compare(a, c);
      out.draws[0] += old.calls; out.draws[1] += now.calls; out.triangles[0] += old.triangles; out.triangles[1] += now.triangles;
      out.off += change.off; out.far += change.far; out.nudgedOff += nudge.off; out.nudgedFar += nudge.far; out.views++;
      if (change.far <= worst) continue;
      worst = change.far;
      // Batched view, dimmed, with one-step pixels blue and larger ones red.
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = canvas.getContext('2d')!, image = pen.createImageData(w, h);
      for (let i = 0; i < a.length; i += 4) {
        const to = ((h - 1 - Math.floor(i / 4 / w)) * w + (i / 4) % w) * 4;
        const d = Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!));
        image.data.set(d > 1 ? [255, 40, 40, 255] : d ? [60, 90, 255, 255] : [b[i]! * .6, b[i + 1]! * .6, b[i + 2]! * .6, 255], to);
      }
      pen.putImageData(image, 0, 0); out.picture = canvas.toDataURL('image/png');
    }
    const error = gl.getError();
    camera.position.copy(position); camera.quaternion.copy(turned); camera.updateMatrixWorld(); plants(true, 0);
    return { ...out, error, pixels: w * h };
  });
  const each = (n: number): number => Math.round(n / result.views);
  const compared: Compared = { ...result, draws: [each(result.draws[0]), each(result.draws[1])], triangles: [each(result.triangles[0]), each(result.triangles[1])] };
  console.log(`${mode} | ${name} | ${counts.plants} plants, ${counts.bushes} bushes, ${counts.stubs} picked | ${result.views} views of ${result.pixels} px | draws ${compared.draws.join(' → ')} | triangles ${compared.triangles.join(' → ')} | pixels changed ${result.off}, by more than a step ${result.far} | old plants nudged: ${result.nudgedOff}, ${result.nudgedFar} | redrawn: ${result.noise}`);
  writeFileSync(info.outputPath('changed.png'), Buffer.from(result.picture.split(',')[1]!, 'base64'));
  expect(result.error).toBe(0);
  return compared;
}

for (const mode of ['quality', 'performance']) for (const place of PLACES) {
  test(`batched plants look the same: ${place.name}, ${mode}`, async ({ page }, info) => {
    const errors = await start(page, mode);
    await arrive(page, place);
    await page.screenshot({ path: info.outputPath('played.png'), scale: 'css' });
    const compared = await comparePlants(page, info, mode, place.name);
    expect.soft(compared.off).toBeLessThan(compared.nudgedOff);
    expect.soft(compared.far).toBeLessThan(compared.nudgedFar);
    expect.soft(compared.draws[1]).toBeLessThan(compared.draws[0]);
    expect(errors).toEqual([]);
  });
}

test('a plant that sways wrongly, or whose shadow does, is caught', async ({ page }) => {
  const errors = await start(page, 'quality');
  await arrive(page, PLACES[1]!); await addOldPlants(page);
  const seen = await page.evaluate(async () => {
    const g = globalThis as any, r = g.__renderer3d, camera = r.activeCamera(), shadows = r.renderer.shadowMap, gl = r.renderer.getContext() as WebGL2RenderingContext;
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    camera.position.y += 1; camera.rotation.set(-.6, .2, 0, 'YXZ'); camera.updateMatrixWorld();
    const draw = (batched: boolean, phase: number, shadowPhase = phase): Uint8Array => {
      const pixels = new Uint8Array(w * h * 4);
      g.__plants(batched, shadowPhase); shadows.needsUpdate = true; r.finish.render();
      if (shadowPhase !== phase) { g.__plants(batched, phase); shadows.needsUpdate = false; r.finish.render(); }
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels); return pixels;
    };
    const far = (a: Uint8Array, b: Uint8Array): number => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i]! - b[i]!), Math.abs(a[i + 1]! - b[i + 1]!), Math.abs(a[i + 2]! - b[i + 2]!)) > 1) n++; return n; };
    draw(false, 1); draw(true, 1);
    const old = draw(false, 1), out = { right: far(old, draw(true, 1)), late: far(old, draw(true, 1.4)), staleShadow: far(old, draw(true, 1, 3.5)) };
    g.__plants(true, 0); return out;
  });
  console.log(`far pixels: right ${seen.right}, sway .4 rad late ${seen.late}, shadow from another moment ${seen.staleShadow}`);
  expect(seen.late).toBeGreaterThan(seen.right * 5 + 500);
  expect(seen.staleShadow).toBeGreaterThan(seen.right * 2 + 100);
  expect(errors).toEqual([]);
});

test('plants are picked, grow back and stream in one at a time', async ({ page }) => {
  const errors = await start(page, 'quality');
  await arrive(page, PLACES[1]!);
  const result = await page.evaluate(async () => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), { state } = world, r = g.__renderer3d;
    const frames = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
    const until = async (done: () => boolean): Promise<boolean> => { for (let i = 0; i < 400 && !done(); i++) await frames(1); return done(); };
    const green = (): any[] => state.resourceNodes.filter((node: any) => node.kind === 'plant' || node.kind === 'berry-bush');
    /** What the batches really draw: "part:x,z" for every instance. */
    const drawn = (): string[] => r.world.plants.root.children.flatMap((mesh: any) => Array.from({ length: mesh.count }, (_, i) =>
      `${mesh.name}:${mesh.instanceMatrix.array[i * 16 + 12].toFixed(2)},${mesh.instanceMatrix.array[i * 16 + 14].toFixed(2)}`)).sort();
    const names = Object.fromEntries((['plant', 'berry-bush', 'cut'] as const).map(form => [form, r.plantArt.parts(form).map((part: any) => part.name)]));
    /** What should be drawn, from the nodes whose visuals are streamed in. */
    const wanted = (): string[] => green().filter(node => r.entityVisuals.has(`resource:${node.id}`)).flatMap(node =>
      names[node.hp > 0 ? node.kind : 'cut']!.map((name: string) => `${name}:${(node.x / 16).toFixed(2)},${(node.y / 16).toFixed(2)}`)).sort();
    const same = (): boolean => !r.world.entitySync && JSON.stringify(drawn()) === JSON.stringify(wanted());
    const out: Record<string, unknown> = { arrived: await until(same), shown: drawn().length };
    // Pick one plant and one bush; the other plants' batches must not be rewritten.
    const near = green().filter(node => node.hp > 0 && r.entityVisuals.has(`resource:${node.id}`));
    const bush = near.find(node => node.kind === 'berry-bush'), fern = near.find(node => node.kind === 'plant');
    const versions = (): number[] => r.world.plants.root.children.filter((mesh: any) => mesh.name === names.plant![0] && mesh.geometry === r.plantArt.parts('plant')[0].geometry).map((mesh: any) => mesh.instanceMatrix.version);
    const before = versions();
    bush.hp = 0; bush.respawnAtTick = state.tick + 60;
    out.bushPicked = await until(() => same() && drawn().includes(`plant.stub:${(bush.x / 16).toFixed(2)},${(bush.y / 16).toFixed(2)}`));
    out.fernsLeftAlone = JSON.stringify(before) === JSON.stringify(versions());
    fern.hp = 0; fern.respawnAtTick = state.tick + 60; out.fernPicked = await until(same);
    out.grownBack = await until(() => bush.hp > 0 && fern.hp > 0 && same());
    // Walk right across the area: the drawn set always matches what is streamed in.
    const wrong: number[] = [], sets = new Set<string>();
    for (let step = 0; step < 20; step++) {
      Object.assign(state.player, { x: (10 + step * 7) * 16, y: (20 + step * 6) * 16 }); world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      await frames(16); if (!await until(same)) wrong.push(step); sets.add(JSON.stringify(drawn()));
    }
    out.wrong = wrong; out.sets = sets.size;
    // The swing advances.
    const phase = r.plantArt.sway.value.x; await frames(30); out.swings = r.plantArt.sway.value.x !== phase && r.plantArt.sway.value.y === .025;
    return out;
  });
  console.log(JSON.stringify(result));
  expect(result).toMatchObject({ arrived: true, bushPicked: true, fernsLeftAlone: true, fernPicked: true, grownBack: true, wrong: [], swings: true });
  expect(result.sets).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});
