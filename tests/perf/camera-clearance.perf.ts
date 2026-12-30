import { expect, test, type Page } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * The third-person wall check (src/three/cameraBlockers.ts) skips triangles
 * by box. The camera must still stop exactly where it did when Three tested
 * every one, so the page is served both, and each call is answered twice with
 * the same rays and blockers. Views are random but repeatable: inside and
 * around every town room, on the rocks, in a player base, at every zoom.
 * The comparison does not depend on speed, so areas can run side by side. Run
 * `cost` by itself: it times the check with the CPU slowed 4x.
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts camera-clearance --project=desktop -g "camera stops|comparison|walking" --workers=4
 * and: npx playwright test -c tests/perf/playwright.perf.config.ts camera-clearance --project=desktop -g cost
 */
test.describe.configure({ mode: 'parallel' });

const OLD = `
const threeRay = new THREE.Raycaster();
const isDrawn = (object) => { for (let node = object; node; node = node.parent) if (!node.visible || node.userData.worldLabel) return false; return true; };
function everyTriangle(origin, targets, near, roots) {
  threeRay.camera = globalThis.__renderer3d.firstPersonCamera; threeRay.near = near;
  let clear = 1;
  for (const target of targets) {
    const span = target.clone().sub(origin), length = span.length();
    threeRay.set(origin, span.normalize()); threeRay.far = length;
    const hit = threeRay.intersectObjects([...roots], true).find((hit) => hit.object.isMesh && isDrawn(hit.object));
    if (hit) clear = Math.min(clear, hit.distance / length);
  }
  return clear;
}
export function clearFraction(...args) { return globalThis.__everyTriangle ? everyTriangle(...args) : byBox(...args); }
`;

async function open(page: Page, ...edits: (readonly [string, string])[]): Promise<void> {
  await page.route('**/src/three/cameraBlockers.ts*', async route => {
    const response = await route.fetch();
    let body = await response.text();
    for (const [find, replace] of [['export function clearFraction(', 'function byBox('], ...edits] as const) {
      if (!body.includes(find)) throw Error(`cameraBlockers.ts no longer has: ${find}`);
      body = body.replace(find, replace);
    }
    await route.fulfill({ response, body: body + OLD });
  });
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d&graphics=performance', 90_000);
  await waitForDebugHandles(page);
}

/** `half` splits Elaris's seven rooms over two tests; `rebuilt` opens every district, so all of its rooms stand. */
interface Area { name: string; area?: [number, number]; town?: 'fallen' | 'rebuilt'; half?: 0 | 1; base?: boolean; rocks?: string[] }
const AREAS: Area[] = [
  { name: 'Elaris, first half', half: 0 },
  { name: 'Elaris, second half and a player base', half: 1, base: true },
  { name: 'fallen Elaris', town: 'fallen' },
  { name: 'rebuilt Elaris, first half', town: 'rebuilt', half: 0 },
  { name: 'rebuilt Elaris, second half', town: 'rebuilt', half: 1 },
  { name: 'Cinderpost before the fall and the Cinder Quarry', area: [-3, 0], rocks: ['landmark.cinder-quarry.rock', 'landmark.cinder-quarry.carved', 'highland.'] },
  { name: 'Cinderpost', area: [-3, 0], town: 'rebuilt' },
  { name: 'Ironwatch and its highlands', area: [0, -3], town: 'rebuilt', rocks: ['highland.'] },
  { name: 'Verdant Reach', area: [1, 0], town: 'rebuilt' },
  { name: 'Kestrel Crossing', area: [2, -2], town: 'rebuilt' },
  { name: 'Stillwater', area: [-1, 3], town: 'rebuilt' },
  { name: 'Hollowmarch', area: [-2, -2], town: 'rebuilt' },
  { name: 'Sylvaren', area: [2, 0], town: 'rebuilt' },
  { name: 'Fallowmere', area: [1, 2], town: 'rebuilt' },
];

interface Tally { place: string; views: number; stopped: number; inside: number; wrong: string[] }

async function compare(page: Page, { area, town, half, base, rocks = [] }: Area, views: number): Promise<Tally[]> {
  await page.evaluate(async ({ area, town, base }) => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), state = world.state, r = g.__renderer3d;
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    state.player.hp = state.player.maxHp = 10_000;
    if (town) state.player.level = 8;
    if (town === 'rebuilt') {
      const { CHARTER_DISTRICT_IDS, CIVIC_BUILDINGS, civicBuildingTotalLays } = await import('/src/content/civicBuild.ts' as string);
      for (const building of CIVIC_BUILDINGS) state.civic.lays[building.id] = civicBuildingTotalLays(building);
      state.civic.charterOrder = [...CHARTER_DISTRICT_IDS];
    }
    if (town && !area) r.rebuildWorld();
    if (area) {
      const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
      enterWorldArea(state, ...area);
      world.gridMovement.lastSafe = null; world.snapRenderPoseToState(); world.beginAreaTransition();
      for (let i = 0; i < 1200 && (i < 5 || world.transitioningArea || r.areaKey !== state.currentArea.key); i++) await new Promise(requestAnimationFrame);
    }
    if (base) {
      const template = { hp: 100, maxHp: 100, rotated: false };
      for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) for (const definitionId of ['wood-ceiling', 'wood-floor', ...(x ? [] : ['wood-wall'])])
        state.buildings.push({ ...template, id: `${definitionId}-${x}-${z}`, definitionId, tileX: 40 + x, tileY: 118 + z, ...(definitionId === 'wood-ceiling' ? { ceilingLevel: 1 } : definitionId === 'wood-wall' ? { boundaryEdge: 'west' } : {}) });
    }
    view.setRequested('first-person'); view.setThirdPerson(true);
  }, { area, town, base });
  await page.waitForTimeout(1500);
  return page.evaluate(async ({ half, base, rocks, views }) => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), state = world.state, r = g.__renderer3d;
    const { firstPersonView: view, THIRD_PERSON_PIVOT_HEIGHT } = await import('/src/three/firstPersonView.ts' as string);
    let seed = 7;
    const random = (from: number, to: number): number => { seed = (seed * 48271) % 2147483647; return from + seed / 2147483647 * (to - from); };
    const settle = async (x: number, z: number, ready = (): boolean => true): Promise<void> => {
      Object.assign(state.player, { x: Math.round(x * 16), y: Math.round(z * 16) }); world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      for (let i = 0; i < 900 && (i < 10 || !ready()); i++) await new Promise(requestAnimationFrame);
    };
    interface Spot { place: string; x0: number; z0: number; x1: number; z1: number; top: number; inside?: (x: number, z: number) => boolean; ready?: () => boolean }
    const rooms = r.townRooms, middle = rooms.length >> 1;
    const spots: Spot[] = (half === undefined ? rooms : half ? rooms.slice(middle) : rooms.slice(0, middle)).map((entry: any): Spot => {
      const { footprint: f } = entry.room.building;
      return { place: entry.room.building.displayName, x0: f.tileX - 3, z0: f.tileY - 3, x1: f.tileX + f.tilesWide + 3, z1: f.tileY + f.tilesHigh + 3, top: 7,
        inside: (x, z) => entry.room.contains(x, z), ready: () => entry.ready && entry.room.root.visible };
    });
    if (base) spots.push({ place: 'player base', x0: 37, z0: 115, x1: 49, z1: 127, top: 4 });
    r.worldRoot.traverse((o: any) => {
      if (!o.isMesh || !rocks.some(name => o.name.startsWith(name)) || o.name.endsWith('.cap')) return;
      o.geometry.computeBoundingBox();
      const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      spots.push({ place: o.name, x0: box.min.x - 2, z0: box.min.z - 2, x1: box.max.x + 2, z1: box.max.z + 2, top: box.max.y + 1 });
    });
    const zoom = view.thirdPersonZoom, tallies = [];
    for (const { place, x0, z0, x1, z1, top, inside, ready } of spots) {
      await settle((x0 + x1) / 2, (z0 + z1) / 2, ready);
      if (ready && !ready()) throw Error(`${place}: its room never appeared`);
      r.scene.updateMatrixWorld(true);
      const tally = { place, views, stopped: 0, inside: 0, wrong: [] as string[] };
      for (let i = 0; i < views; i++) {
        const x = random(x0, x1), z = random(z0, z1), yaw = random(0, 360), pitch = random(-85, 85);
        const pivot = { x, y: r.terrainRelief.heightAt(x, z) + THIRD_PERSON_PIVOT_HEIGHT + (i % 3 ? 0 : random(0, top)), z };
        view.thirdPersonZoom = [1.5, 3.8, 10, random(1.5, 10)][i % 4]!;
        g.__everyTriangle = true; const old = r.thirdPersonClearance(pivot, yaw, pitch);
        g.__everyTriangle = false; const now = r.thirdPersonClearance(pivot, yaw, pitch);
        if (old < view.thirdPersonZoom) tally.stopped++;
        if (inside?.(x, z)) tally.inside++;
        // The last bit may differ: the fraction is now scaled by the zoom after the smallest is picked.
        if (Math.abs(old - now) > 1e-12) tally.wrong.push(`${x.toFixed(2)},${pivot.y.toFixed(2)},${z.toFixed(2)} yaw ${yaw.toFixed(0)} pitch ${pitch.toFixed(0)} zoom ${view.thirdPersonZoom.toFixed(1)}: ${old} → ${now}`);
      }
      view.thirdPersonZoom = zoom; tallies.push(tally);
    }
    return tallies;
  }, { half, base, rocks, views });
}

for (const area of AREAS) test(`the camera stops where it did: ${area.name}`, async ({ page }) => {
  await open(page);
  const tallies = await compare(page, area, 300);
  for (const { place, views, stopped, inside, wrong } of tallies) {
    console.log(`${area.name} | ${place} | ${views} views, ${inside} indoors, ${stopped} stopped short | different ${wrong.length}`, wrong.slice(0, 3).join('; '));
    expect.soft(wrong, place).toEqual([]);
    expect.soft(stopped, `${place}: views that meet something`).toBeGreaterThan(views / 50);
  }
  for (const rock of area.rocks ?? []) expect(tallies.some(({ place }) => place.startsWith(rock)), rock).toBe(true);
});

test('the comparison catches boxes that are too small', async ({ page }) => {
  await open(page, ['const SLACK = 1e-4;', 'const SLACK = -.05;']);
  const tallies = await compare(page, { name: 'Verdant Reach', area: [1, 0] }, 300);
  expect(tallies.reduce((sum, { wrong }) => sum + wrong.length, 0)).toBeGreaterThan(20);
});

const SPOTS = [['open ground', 40.5, 120.5], ['Arena', 62.5, 106.5], ['town square', 80.5, 83.5], ['Market', 72.5, 108.5]] as const;

/** Stand the player at a spot in third person and wait for the rooms around it. */
async function stand(page: Page, x: number, z: number): Promise<void> {
  await page.evaluate(async ([x, z]) => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), { state } = world, r = g.__renderer3d;
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    state.player.hp = state.player.maxHp = 10_000;
    Object.assign(state.player, { x: Math.round(x * 16), y: Math.round(z * 16) }); world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
    view.setRequested('first-person'); view.setThirdPerson(true);
    const waiting = (): boolean => r.townRooms.some(({ ready, room: { centre } }: any) => !ready && Math.hypot(centre.x - x, centre.z - z) < 12);
    for (let i = 0; i < 900 && (i < 60 || waiting()); i++) await new Promise(requestAnimationFrame);
  }, [x, z] as const);
}

test('walking up to a building never measures it all in one frame', async ({ page }) => {
  await open(page, ['return { boxes, fresh: runs.done - done };', '(globalThis.__measured ??= []).push([limit === Infinity, runs.done - done]); return { boxes, fresh: runs.done - done };']);
  // From open ground on the west side, past the Arena and the Market.
  await stand(page, 44.5, 106.5);
  const { most, late, all } = await page.evaluate(async () => {
    const g = globalThis as any, world = g.__game.scene.getScene('world'), { state } = world;
    const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
    let most = 0, late = 0, all = 0;
    g.__measured = [];
    // A sprint's 7 tiles a second at 60 frames, looking all round.
    for (let x = 44.5; x < 76; x += 7 / 60) {
      view.look.yawDegrees = x * 60 % 360;
      Object.assign(state.player, { x: Math.round(x * 16), y: Math.round(106.5 * 16) }); world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      await new Promise(requestAnimationFrame);
      const seen: [boolean, number][] = g.__measured; g.__measured = [];
      const triangles = seen.reduce((sum, [, runs]) => sum + runs * 16, 0);
      most = Math.max(most, triangles); all += triangles;
      for (const [needed, runs] of seen) if (needed) late += runs * 16;
    }
    return { most, late, all };
  });
  console.log(`walking up: ${all} triangles measured, at most ${most} in a frame, ${late} not ahead of time`);
  expect(all).toBeGreaterThan(10_000);
  expect(most).toBeLessThan(1500);
});

test('cost', async ({ page }) => {
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  const results: Record<string, { old: number; now: number }> = {};
  for (const [name, x, z] of SPOTS) {
    await stand(page, x, z);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    results[name] = await page.evaluate(async ([x, z]) => {
      const g = globalThis as any, r = g.__renderer3d;
      const { THIRD_PERSON_PIVOT_HEIGHT } = await import('/src/three/firstPersonView.ts' as string);
      const pivot = { x, y: r.terrainRelief.heightAt(x, z) + THIRD_PERSON_PIVOT_HEIGHT, z };
      const time = (every: boolean, calls: number): number => {
        g.__everyTriangle = every; const from = performance.now();
        for (let i = 0; i < calls; i++) r.thirdPersonClearance(pivot, i * 360 / calls, -10);
        const each = (performance.now() - from) / calls; g.__everyTriangle = false; return each;
      };
      const old: number[] = [], now: number[] = [], middle = (list: number[]): number => list.sort((a, b) => a - b)[list.length >> 1]!;
      time(false, 300);
      for (let round = 0; round < 15; round++) { old.push(time(true, 3)); now.push(time(false, 40)); await new Promise(requestAnimationFrame); }
      return { old: middle(old), now: middle(now) };
    }, [x, z] as const);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`${name} | per check at 4x: every triangle ${results[name]!.old.toFixed(2)} ms, by box ${results[name]!.now.toFixed(2)} ms`);
  }
  for (const [name] of SPOTS.slice(1)) expect.soft(results[name]!.now, name).toBeLessThan(results[name]!.old / 5);
});
