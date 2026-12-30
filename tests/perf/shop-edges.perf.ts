import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openApp, waitForDebugHandles } from '../e2e/app';

/**
 * A Blender shop where it is most likely to look wrong, as pictures in
 * tmp/<shop>/edge-<case>-<n>.png: half-built, its distant copies seen close up,
 * third person outside and in, performance graphics, after dark, and with its
 * file missing. `relight` (the forge only) shows it rebuilt but cold, then lit by
 * the game itself when Mara comes home. SHOP picks the shop and CASES a subset.
 */
const SHOP = process.env.SHOP ?? 'market';
const OUT = process.env.PASS ? `tmp/realism/${process.env.PASS}` : `tmp/${SHOP}`;
type Stand = readonly [x: number, z: number, yaw: number, pitch: number];
/** Player tile, yaw (0 north, 90 west, 180 south) and pitch: the street, straight on, indoors, and its best detail. */
const SPOTS: Record<string, { street: Stand; front: Stand; indoors: Stand; detail: Stand }> = {
  'verdant-feed-barn': { street: [96, 87, 33, 13], front: [90, 88, 0, 13], indoors: [90.5, 80, 0, 18], detail: [92, 84, 15, 0] },
  'verdant-stockyards': { street: [74, 88, 32, 13], front: [68, 88, 0, 13], indoors: [68.5, 80, 0, 18], detail: [70, 84, 10, 0] },
  farm: { street: [85, 87, 33, 11], front: [79, 87, 0, 11], indoors: [79.5, 80, 0, 18], detail: [79.5, 85, 0, 26] },
  market: { street: [82.2, 88.4, 178, 6], front: [79.6, 85, 200, 5], indoors: [82, 96.3, 8, 20], detail: [89, 87.6, 140, 4] },
  tavern: { street: [74.6, 83.4, 148, 10], front: [69, 82.6, 180, 10], indoors: [69.2, 90.6, 0, 25], detail: [71.4, 86.4, 158, 8] },
  weaponsmith: { street: [80.6, 84.8, 34, 12], front: [75.7, 85.6, 0, 12], indoors: [76, 77.6, 180, 25], detail: [73.1, 81.4, 354, -4] },
  'magic-shop': { street: [104.2, 87.0, 24, 14], front: [99, 86.6, 0, 14], indoors: [99, 74.8, 180, 20], detail: [99.6, 77.9, 0, 64] },
  armoury: { street: [94.6, 82.0, 24, 12], front: [89.4, 81.6, 0, 12], indoors: [89.2, 69.8, 180, 20], detail: [91.4, 77.2, 0, 14] },
  street: { street: [86, 97.6, 180, 6], front: [93, 84.6, 180, 6], indoors: [86, 98.8, 150, 6], detail: [97.6, 86.6, 212, 10] },
  arena: { street: [76.8, 91.4, 158, 4], front: [72.0, 94.4, 180, 14], indoors: [72.5, 103.4, 0, 12], detail: [72.0, 94.6, 180, 12] },
  church: { street: [70.6, 86.0, 20, 14], front: [66, 85.4, 0, 14], indoors: [66, 70.6, 180, 20], detail: [66, 79.4, 0, 28] },
};
const CASES = (process.env.CASES ?? `${SHOP === 'street' || SHOP === 'farm' ? '' : 'rising,'}far,third,performance,night,missing${SHOP === 'weaponsmith' ? ',relight' : ''}`).split(',');

for (const name of CASES) test(`${SHOP} ${name}`, async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => { if (/Shader Error|VALIDATE_STATUS|WebGL.*INVALID/.test(message.text())) errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  if (name === 'missing') await page.route(`**/${SHOP}.glb`, (route) => route.abort());
  await page.addInitScript(() => localStorage.setItem('elaris.testViewMode', 'first-person'));
  await openApp(page, 'render=3d');
  await waitForDebugHandles(page);
  if (SHOP === 'street') {
    const loaded = await page.evaluate(() => {
      const root = (globalThis as any).__renderer3d.worldRoot;
      return ['elaris.districts', 'elaris.street.homes', 'elaris.street.stalls']
        .map(n => root.getObjectsByProperty('name', n).length);
    });
    expect(loaded).toEqual(name === 'missing' ? [1, 0, 0] : [1, 1, 1]);
  }
  const { street, front, indoors, detail } = SPOTS[SHOP]!;
  const shots: { at: Stand; level: number; laid?: number; home?: boolean }[] = name === 'rising' ? [1, 2, 3].map((laid) => ({ at: street, level: 8, laid }))
    : name === 'region' ? [{ at: [79.5, 97, 0, 5], level: 8 }]
    : name === 'third' ? [{ at: front, level: 1 }, { at: indoors, level: 1 }]
      : name === 'night' ? [{ at: street, level: 1 }, { at: detail, level: 1 }, { at: front, level: 1 }]
        : name === 'relight' ? [false, true].map((home) => ({ at: street, level: 8, laid: 4, home }))
          : [{ at: street, level: 1 }, { at: street, level: 8 }];
  mkdirSync(OUT, { recursive: true });
  for (const [i, shot] of shots.entries()) {
    const picture = await page.evaluate(async ({ shot, name, shop }) => {
      const g = globalThis as any, renderer = g.__renderer3d, world = g.__game.scene.getScene('world'), state = world.state;
      const { civicBuilding, civicBuildingTotalLays } = await import('/src/content/civicBuild.ts' as string);
      const { firstPersonView: view } = await import('/src/three/firstPersonView.ts' as string);
      const { graphicsSettings } = await import('/src/three/graphicsSettings.ts' as string);
      graphicsSettings.set(name === 'performance' ? 'performance' : 'quality');
      const [x, z, yaw, pitch] = shot.at;
      state.player.level = shot.level;
      const verdantHall = shop === 'verdant-stockyards' || shop === 'verdant-feed-barn';
      if (shot.laid || verdantHall) state.civic.lays[shop] = Math.round(civicBuildingTotalLays(civicBuilding(shop)) * (shot.laid ?? 4) / 4);
      if (name === 'region') {
        for (const id of ['verdant-stockyards', 'verdant-feed-barn']) state.civic.lays[id] = civicBuildingTotalLays(civicBuilding(id));
      }
      if (name === 'night') {
        const { startDangerPhaseNow, survivalSchedule } = await import('/src/simulation/survivalCycle.ts' as string);
        const { createOpeningThreat } = await import('/src/content/onboarding.ts' as string);
        if (state.onboarding.firstThreat) state.onboarding.firstThreat = createOpeningThreat('ordinary');
        for (let i = 0; i < 6; i++) { // on to a raid's night: the Whiteout is bright
          startDangerPhaseNow(state); const now = survivalSchedule(state);
          if (now.phase === 'danger' && now.threat !== 'raid') state.tick += now.dangerDurationTicks; else if (now.phase === 'danger') break;
        }
      }
      // Change area and rebuild in the same turn, after the night setup imports.
      if ((shop === 'farm' || verdantHall) && state.currentArea.key !== '1,0') {
        const { enterWorldArea } = await import('/src/simulation/areas.ts' as string);
        enterWorldArea(state, 1, 0);
      }
      if (shot.home !== undefined) { state.restoration.fallenAtTick = 0; state.restoration.maraStage = shot.home ? 'returned' : 'hearth'; }
      if (!shot.home) renderer.rebuildWorld(); // Mara's return has to redraw the forge by itself
      view.setRequested('first-person'); view.setThirdPerson(name === 'third');
      Object.assign(state.player, { x: x * 16, y: z * 16 }); world.gridMovement.lastSafe = null; world.snapRenderPoseToState();
      view.look.yawDegrees = yaw; view.look.pitchDegrees = pitch;
      await new Promise((done) => setTimeout(done, 3_000));
      if (name === 'far') renderer.scene.traverse((o: any) => {
        if (o.isLOD && (shop === 'street' || o.parent?.parent?.name === `town.${shop}` ||
          o.parent?.name === `shop-model.${shop}.whole` && verdantHall)) o.levels[1].distance = 2;
      });
      await new Promise((done) => setTimeout(done, 200));
      return new Promise<string>((resolve) => {
        const finish = renderer.finish, own = Object.hasOwn(finish, 'render'), render = finish.render;
        finish.render = function (...args: unknown[]) {
          render.apply(this, args); if (own) finish.render = render; else delete finish.render;
          const copy = document.createElement('canvas'); copy.width = 800; copy.height = 450;
          copy.getContext('2d')!.drawImage(renderer.renderer.domElement, 0, 0, 800, 450); resolve(copy.toDataURL('image/png'));
        };
      });
    }, { shot, name, shop: SHOP });
    if (name === 'region') expect(await page.evaluate(() => {
      const root = (globalThis as any).__renderer3d.worldRoot;
      return ['verdant-stockyards','farm@1,0','verdant-feed-barn'].map(id =>
        root.getObjectsByProperty('name', `shop-model.${id}.whole`).map((o: any) => o.parent.position.x));
    })).toEqual([[68.5],[79.5],[90.5]]);
    if (SHOP === 'verdant-stockyards' || SHOP === 'verdant-feed-barn') expect(await page.evaluate(shop => {
      const root = (globalThis as any).__renderer3d.worldRoot;
      const left = shop === 'verdant-stockyards' ? 65 : 87;
      const halls = root.getObjectsByProperty('name', 'town.farm');
      const hall = halls.find((o: any) => o.position.x === left + 3.5);
      const model = hall?.getObjectByName(`shop-model.${shop}.whole`);
      const room = root.getObjectsByProperty('name', 'town-room:farm').some((o: any) => o.position.x === left);
      return [hall?.userData.quaterniusReady, !!model, !!hall?.getObjectByName('building-sign.farm'),
        room, !!root.getObjectByName('shop-model.farm@1,0.whole'), !!model?.getObjectByName(`${shop}.far`)?.visible];
    }, SHOP)).toEqual([true, name !== 'missing', name !== 'rising', name !== 'rising', true, name === 'far']);
    if (SHOP === 'farm') expect(await page.evaluate(() => {
      const root = (globalThis as any).__renderer3d.worldRoot;
      const farms = root.getObjectsByProperty('name', 'town.farm');
      const farm = farms.find((o: any) => o.position.x === 79.5);
      return [farm?.userData.quaterniusReady, !!farm?.getObjectByName('shop-model.farm@1,0.whole'),
        root.getObjectsByProperty('name', 'shop-model.farm@1,0.whole').length];
    })).toEqual([true, name !== 'missing', name === 'missing' ? 0 : 1]);
    if (SHOP === 'weaponsmith') expect(await page.evaluate(() => {
      const bench = (globalThis as any).__renderer3d.worldRoot.getObjectByName('town.public-workbench');
      let draws = 0, triangles = 0;
      bench.traverse((o: any) => {
        if (o.isMesh) { draws++; triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3; }
      });
      return [bench.position.x, bench.position.z, bench.children.length, draws, triangles];
    })).toEqual([74, 80.5, 1, ...(name === 'missing' ? [2, 298] : [1, 296])]);
    if (shot.home !== undefined) expect(await page.evaluate(() => {
      let coals = 0, lamps = -1;
      (globalThis as any).__renderer3d.scene.getObjectByName('town.weaponsmith').traverse((o: any) => {
        if (o.name === 'forge.street-coals') coals++;
        if (o.material?.userData?.lampsLit) lamps = o.material.userData.lampsLit.value;
      });
      return { coals, lamps };
    })).toEqual(shot.home ? { coals: 1, lamps: 1 } : { coals: 0, lamps: 0 });
    writeFileSync(`${OUT}/edge-${name}-${i}.png`, Buffer.from(picture.split(',')[1]!, 'base64'));
  }
  expect(errors).toEqual([]);
});
