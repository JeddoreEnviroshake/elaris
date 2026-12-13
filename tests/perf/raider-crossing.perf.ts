import { expect, test, type Page } from '@playwright/test';
import { openApp, reloadApp, waitForDebugHandles } from '../e2e/app';
import { readSavedState } from '../e2e/save';

/**
 * Raiders across borders (open-world-plan.md, seamless borders part B), the
 * renderer half. Forces a chasing roamer, a chasing wave raider and two
 * resting drifters next to a border through the DEV handles, then walks
 * across and checks, frame by frame, that:
 *   - carried chasers keep the same rig (same object) and the same spot
 *     relative to the camera, so they neither pop nor slide;
 *   - the area just left keeps drawing its resting drifters, standing still,
 *     with the rigs handed over from the live roster;
 *   - no raider id is ever drawn twice, through quick back-and-forth crossings;
 *   - a reload mid-chase draws the carried chaser outside the area's bounds.
 * Screenshots land in tmp/perf/results. `CROSSING=x,y>x,y` picks the border.
 * Run: npx playwright test -c tests/perf/playwright.perf.config.ts raider-crossing --project=desktop
 */

const TILE = 16;
const AREA_PX = 160 * TILE;

interface RigSample { id: string; uuid: string; where: 'live' | 'slot'; x: number; z: number }

async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = globalThis as any; const scene = g.__game.scene.getScene('world');
    return !scene.transitioningArea && g.__renderer3d.areaKey === scene.state.currentArea.key;
  }, undefined, { timeout: 30_000 });
}

async function frames(page: Page, count = 2): Promise<void> {
  await page.evaluate(async (count) => {
    for (let i = 0; i < count; i += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
  }, count);
}

/** Every drawn raider rig, relative to the camera target (what the screen shows). */
async function rigs(page: Page): Promise<RigSample[]> {
  return page.evaluate(() => {
    const r = (globalThis as any).__renderer3d;
    const out: RigSample[] = [];
    r.scene.traverseVisible((o: any) => {
      const live = o.parent === r.raiderRoot;
      if (!live && o.parent?.name !== 'world.slot.raiders') return;
      const p = o.position.clone(); o.parent.localToWorld(p);
      out.push({ id: o.name, uuid: o.uuid, where: live ? 'live' : 'slot', x: p.x - r.cameraTarget.x, z: p.z - r.cameraTarget.z });
    });
    return out;
  });
}

function expectNoDuplicates(samples: RigSample[]): void {
  const ids = samples.map((sample) => sample.id);
  expect(new Set(ids).size, `duplicate raider rigs: ${ids.join(', ')}`).toBe(ids.length);
}

async function cross(page: Page, direction: string): Promise<void> {
  await page.evaluate(async (direction) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const { enterAdjacentArea } = await import('/src/simulation/areas.ts' as string);
    enterAdjacentArea(scene.state, direction);
    scene.snapRenderPoseToState();
    scene.continueAcrossBorder();
  }, direction);
}

test('raiders across borders', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  test.setTimeout(240_000);
  const [from, to] = (process.env.CROSSING ?? '1,0>2,0').split('>').map((key) => key.split(',').map(Number) as [number, number]);
  const dx = to![0] - from![0], dy = to![1] - from![1];
  const forward = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
  const back = dx === 1 ? 'left' : dx === -1 ? 'right' : dy === 1 ? 'up' : 'down';
  const shot = (name: string) => page.screenshot({ path: testInfo.outputPath(`${name}.png`) });

  page.on('pageerror', (error) => console.log('pageerror:', error.message.slice(0, 400)));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  const near = 1.5 * TILE, far = AREA_PX - 1.5 * TILE, mid = 80 * TILE + TILE / 2;
  const start = { x: dx === -1 ? near : dx === 1 ? far : mid, y: dy === -1 ? near : dy === 1 ? far : mid };
  await page.evaluate(async ({ from, start }) => {
    const areas = await import('/src/simulation/areas.ts' as string);
    const scene = (globalThis as any).__game.scene.getScene('world');
    areas.enterWorldArea(scene.state, from![0], from![1]);
    scene.state.player.x = start.x; scene.state.player.y = start.y;
    scene.snapRenderPoseToState();
    scene.beginAreaTransition();
  }, { from, start });
  await settle(page);
  await page.waitForFunction(() => (globalThis as any).__renderer3d.getSnapshot().spareReady, undefined, { timeout: 30_000 });

  // Behind the player (away from the border): a chasing roamer and a chasing
  // wave raider. Along the border, 5 tiles to each side: two resting drifters.
  const along = { x: dy !== 0 ? 1 : 0, y: dx !== 0 ? 1 : 0 };
  await page.evaluate(async ({ start, dx, dy, along, to }) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const state = scene.state;
    // A night raid's danger minute, past the warning, with both areas already
    // settled, so the forced wave raider is the only one and is not swept.
    const { advanceRaid } = await import('/src/simulation/raids.ts' as string);
    if (state.onboarding.firstThreat) Object.assign(state.onboarding.firstThreat, {
      mode: 'ordinary', preparationStartedAtTick: null, fogStartsAtTick: null, fogEndsAtTick: null, releasedAtTick: null,
    });
    const raid = state.gameBalance.raid;
    state.tick = (raid.safePhaseSeconds * 2 + raid.dangerPhaseSecondsByThreat.fog + raid.spawnDelaySeconds + 1) * 60;
    advanceRaid(state);
    state.raidEmergences = [];
    state.raidSettledAreaKeys = [state.currentArea.key, `${to![0]},${to![1]}`];
    state.player.hp = state.player.maxHp = 10_000;
    const base = { hp: 40, maxHp: 40, level: 2, targetBuildingId: null, nextAttackTick: 0 };
    const behind = (tiles: number, side: number) => ({
      x: Math.round(start.x - dx * tiles * 16 + along.x * side * 16), y: Math.round(start.y - dy * tiles * 16 + along.y * side * 16),
    });
    // Keep only what this check places, so the counts are exact.
    state.raiders = [
      { ...base, id: 'xb-roamer', kindId: 'poacher', ...behind(2.5, -1), roaming: true, chasingPlayer: true, homeX: behind(8, 0).x, homeY: behind(8, 0).y },
      { ...base, id: 'xb-wave', kindId: 'breaker', ...behind(3, 1), chasingPlayer: true, emergedAtTick: state.tick - 200 },
      ...[-5, 5].map((side) => {
        const at = { x: Math.round(start.x - dx * 16 + along.x * side * 16), y: Math.round(start.y - dy * 16 + along.y * side * 16) };
        return { ...base, id: `xb-rest${side}`, kindId: 'drifter', ...at, roaming: true, homeX: at.x, homeY: at.y };
      }),
    ];
  }, { start, dx, dy, along, to });
  await frames(page, 30);
  await shot('1-before-crossing');
  const before = await rigs(page);
  expect(before.map((rig) => rig.id).sort()).toEqual(['xb-rest-5', 'xb-rest5', 'xb-roamer', 'xb-wave']);

  // Across: the swap runs in the next frame.
  await cross(page, forward);
  await frames(page, 2);
  const after = await rigs(page);
  await shot('2-just-after-crossing');
  expectNoDuplicates(after);
  for (const id of ['xb-roamer', 'xb-wave']) {
    const was = before.find((rig) => rig.id === id)!, now = after.find((rig) => rig.id === id);
    expect(now, `${id} carried`).toBeTruthy();
    expect(now!.uuid, `${id} keeps its rig`).toBe(was.uuid);
    expect(now!.where).toBe('live');
    // A tick or two of walking, never an area width.
    expect(Math.hypot(now!.x - was.x, now!.z - was.z), `${id} on-screen jump`).toBeLessThan(1);
  }
  for (const id of ['xb-rest-5', 'xb-rest5']) {
    const was = before.find((rig) => rig.id === id)!, now = after.find((rig) => rig.id === id);
    expect(now, `${id} still drawn in the area left`).toBeTruthy();
    expect(now!.uuid, `${id} keeps its rig`).toBe(was.uuid);
    expect(now!.where).toBe('slot');
    expect(Math.hypot(now!.x - was.x, now!.z - was.z), `${id} on-screen jump`).toBeLessThan(1);
  }
  await frames(page, 45);
  await shot('3-chasers-follow');

  // Quick back-and-forth: four crossings, two frames apart.
  for (const direction of [back, forward, back, forward]) {
    await page.evaluate(({ start, direction, dx, dy }) => {
      const state = (globalThis as any).__game.scene.getScene('world').state;
      // Stand at the edge being crossed, as a walking player would.
      const inset = 0.5 * 16 + 1;
      const going = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[direction as 'right']!;
      if (going[0] === 1) state.player.x = 160 * 16 - inset; else if (going[0] === -1) state.player.x = inset;
      if (going[1] === 1) state.player.y = 160 * 16 - inset; else if (going[1] === -1) state.player.y = inset;
      void start; void dx; void dy;
    }, { start, direction, dx, dy });
    await cross(page, direction);
    await frames(page, 2);
    const samples = await rigs(page);
    expectNoDuplicates(samples);
    const swapped = await page.evaluate(() => {
      const g = globalThis as any;
      return g.__renderer3d.areaKey === g.__game.scene.getScene('world').state.currentArea.key;
    });
    expect(swapped, `renderer followed the ${direction} crossing`).toBe(true);
  }
  await frames(page, 20);
  const settled = await rigs(page);
  expectNoDuplicates(settled);
  await shot('4-after-back-and-forth');
  const liveIds = await page.evaluate(() => (globalThis as any).__game.scene.getScene('world').state.raiders.map((r: any) => r.id).sort());
  const drawnLive = settled.filter((rig) => rig.where === 'live').map((rig) => rig.id).sort();
  expect(drawnLive).toEqual(liveIds);

  // Walk back once more and look at the resting drifters across the border.
  await page.evaluate(({ dx, dy }) => {
    const state = (globalThis as any).__game.scene.getScene('world').state;
    if (dx === 1) state.player.x = 0.5 * 16 + 1; if (dx === -1) state.player.x = 160 * 16 - 9;
    if (dy === 1) state.player.y = 0.5 * 16 + 1; if (dy === -1) state.player.y = 160 * 16 - 9;
  }, { dx, dy });
  await frames(page, 30);
  const across = await rigs(page);
  expectNoDuplicates(across);
  await shot('5-resting-drifters-across-border');

  // Reload mid-chase: a carried chaser standing just outside the new area.
  await page.evaluate(({ dx, dy }) => {
    const scene = (globalThis as any).__game.scene.getScene('world');
    const state = scene.state;
    const chaser = state.raiders.find((r: any) => r.id === 'xb-wave') ?? state.raiders.find((r: any) => r.chasingPlayer);
    if (!chaser) throw new Error('no raider to carry');
    chaser.chasingPlayer = true;
    chaser.x = dx === 1 ? -24 : dx === -1 ? 160 * 16 + 24 : state.player.x;
    chaser.y = dy === 1 ? -24 : dy === -1 ? 160 * 16 + 24 : state.player.y;
    (globalThis as any).__xbReloadId = chaser.id;
    scene.onCriticalChanged();
  }, { dx, dy });
  const chaserId = await page.evaluate(() => (globalThis as any).__xbReloadId as string);
  await expect.poll(async () => {
    const saved = await readSavedState(page) as any;
    return saved?.raiders?.find((raider: any) => raider.id === chaserId) ? 'saved' : `tick ${saved?.tick}`;
  }, { timeout: 15_000 }).toBe('saved');
  await reloadApp(page);
  await waitForDebugHandles(page);
  await settle(page);
  await frames(page, 4);
  const reloaded = await page.evaluate((id) => {
    const g = globalThis as any; const r = g.__renderer3d;
    const raider = g.__game.scene.getScene('world').state.raiders.find((entry: any) => entry.id === id);
    const rig = r.raiderVisuals.get(id)?.rig.root;
    if (!raider || !rig) return { missing: true, simX: 0, simY: 0, rigX: 0, rigZ: 0, visible: false };
    return { missing: false, simX: raider.x, simY: raider.y, rigX: rig.position.x, rigZ: rig.position.z, visible: rig.visible && !!rig.parent };
  }, chaserId);
  await shot('6-reloaded-mid-chase');
  expect(reloaded.missing, 'carried chaser survives the reload and is drawn').toBeFalsy();
  expect(reloaded.visible).toBe(true);
  // Drawn where the sim has it, even when that is outside 0..160 tiles.
  expect(Math.abs(reloaded.rigX - reloaded.simX / TILE)).toBeLessThan(1.5);
  expect(Math.abs(reloaded.rigZ - reloaded.simY / TILE)).toBeLessThan(1.5);
  testInfo.annotations.push({ type: 'reload', description: JSON.stringify(reloaded) });
});
