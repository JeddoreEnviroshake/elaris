import { expect, it } from 'vitest';
import { DEFAULT_WORLD_SEED, TILE_SIZE } from '../../src/config/platform';
import { APP_VERSION, CONTENT_VERSION, SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION } from '../../src/config/versions';
import { isRoadTile } from '../../src/content/roads';
import { wildernessGroundBlocked, wildernessReserved } from '../../src/content/wildernessLandforms';
import { buildableById } from '../../src/content/buildingParts';
import { validatePlacement } from '../../src/simulation/gameplayCommands';
import { respawnDestinations } from '../../src/simulation/survivalCycle';
import { canonicalizeGameState } from '../../src/simulation/determinism';
import { teleportLanding } from '../../src/simulation/teleporter';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { describeArea, enterWorldArea, previewAreaActivation, reconcileVerdantMill } from '../../src/simulation/areas';
import { millOptions } from '../../src/simulation/verdantMill';
import { millPlot } from '../../src/content/verdantMill';
import { effectiveBuildingDimensions } from '../../src/simulation/buildingGeometry';
import { createGridMovementState, requestJump, stepMovement } from '../../src/simulation/commands';
import { terrainAt, isTerrainSpawnable } from '../../src/simulation/landscape';
import { liveSiteBlockingRect } from '../../src/simulation/sites';
import { createInitialState, type GameState } from '../../src/simulation/state';

function reach(seed: number) {
  const state = createInitialState(seed);
  enterWorldArea(state, 1, 0);
  return state;
}

// Preliminary survey boxes, not a placement rule. Keep resource and wildlife
// counts separate from fixed terrain so we can spot a deceptively empty site.
function inspect(state: GameState, x: number, z: number) {
  const { seed, currentArea } = state;
  let nonGround = 0, reserved = 0, road = 0;
  for (let i = x - 6; i <= x + 6; i++) for (let j = z - 5; j <= z + 5; j++) {
    if (terrainAt(seed, currentArea, i, j) !== 'ground') nonGround++;
    if (wildernessReserved(seed, currentArea, i, j)) reserved++;
    if (isRoadTile(currentArea.key, i, j)) road++;
  }
  const inside = (a: number, b: number) => Math.abs(a - x) <= 6 && Math.abs(b - z) <= 5;
  const entity = (p: { x: number; y: number }) => inside(Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE));
  return { x, z, nonGround, reserved, road, site: !!liveSiteBlockingRect(state, x - 6, z - 5, 13, 11),
    nodes: state.resourceNodes.filter(entity).length, creatures: state.wildCreatures.filter(entity).length,
    containers: state.containers.filter(entity).length,
    property: state.buildings.filter(b => {
      const { tilesWide, tilesHigh } = effectiveBuildingDimensions(b);
      return b.tileX <= x + 6 && b.tileX + tilesWide > x - 6 && b.tileY <= z + 5 && b.tileY + tilesHigh > z - 5;
    }).map(b => b.id) };
}

it.each([DEFAULT_WORLD_SEED, 731, 42])('Verdant road is traversable both ways on seed %i', seed => {
  const state = reach(seed);
  const plots = [inspect(state, 36, 75), inspect(state, 36, 95)];
  if (process.env.VERDANT_SURVEY) console.log(seed, JSON.stringify(plots), millOptions(seed, state));
  const move = createGridMovementState();
  Object.assign(state.player, { x: TILE_SIZE, y: 85 * TILE_SIZE });
  for (const x of [24, 48, 60, 79, 60, 48, 24, 1]) {
    const target = x * TILE_SIZE;
    const direction = Math.sign(target - state.player.x);
    for (let tick = 0; tick < 600 && direction * (target - state.player.x) > 0; tick++) {
      stepMovement(state, { x: direction, y: 0, continuous: true, slow: false }, 1000 / 60, move);
    }
    expect(state.currentArea.key).toBe('1,0');
    expect(Math.abs(state.player.x - target), 'road x ' + x).toBeLessThan(5);
    expect(state.player.y).toBe(85 * TILE_SIZE);
  }
});

it('detects a saved Verdant base including a bench overlapping just the plot edge', () => {
  const state = reach(DEFAULT_WORLD_SEED);
  delete state.currentArea.verdantMill; // existing world made before the windmill
  state.buildings.push(
    { id: 'west-cache', definitionId: 'field-cache', tileX: 36, tileY: 75 },
    { id: 'west-bench', definitionId: 'workbench', tileX: 29, tileY: 72 },
    { id: 'west-bed', definitionId: 'bed', tileX: 32, tileY: 74 },
  );
  const before = structuredClone(state.buildings);
  enterWorldArea(state, 0, 0);
  const saved = JSON.stringify({ meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION,
    contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 1 }, state });
  const restored = migrateToCurrent(JSON.parse(saved)).save.state;
  enterWorldArea(restored, 1, 0);
  expect(restored.buildings).toEqual(before);
  expect(inspect(restored, 36, 75).property).toEqual(['west-cache', 'west-bench', 'west-bed']);
  expect(inspect(restored, 36, 95).property).toEqual([]);
  const options = millOptions(restored.seed, restored);
  expect(millPlot(restored.currentArea.verdantMill!)).toEqual(options.north ?? options.south);
  const bed = respawnDestinations(restored).find(d => d.bedId === 'west-bed')!;
  expect(wildernessGroundBlocked(restored.seed, restored.currentArea, bed.x / TILE_SIZE, bed.y / TILE_SIZE)).toBe(false);
  if (options.north) expect(inspect(restored, options.north.x - .5, options.north.z - .5).property).toEqual([]);
  enterWorldArea(restored, 0, 0);
  expect(millOptions(restored.seed, previewAreaActivation(restored, describeArea(restored.seed, 1, 0)))).toEqual(options);
});

it('agrees with first-visit previews and preserves the road, spawns and sites', () => {
  for (const seed of [DEFAULT_WORLD_SEED, 731, 42, ...Array.from({ length: 24 }, (_, i) => i)]) {
    const state = createInitialState(seed);
    const preview = previewAreaActivation(state, describeArea(seed, 1, 0));
    const options = millOptions(seed, preview);
    expect(state.visitedAreas['1,0']).toBeUndefined();
    enterWorldArea(state, 1, 0);
    expect(millOptions(seed, state)).toEqual(options);
    const site = state.currentArea.verdantMill;
    expect(site ? millPlot(site) : site).toEqual(options.north ?? options.south);
    expect(preview.currentArea.verdantMill).toEqual(state.currentArea.verdantMill);
    if (seed === DEFAULT_WORLD_SEED) expect(options.north ?? options.south).toBeTruthy();
    for (const plot of Object.values(options)) {
      if (!plot) continue;
      expect(inspect(state, plot.x - .5, plot.z - .5)).toMatchObject({
        nonGround: 0, reserved: 0, road: 0, site: false, creatures: 0, containers: 0, property: [],
      });
      for (const node of state.resourceNodes) {
        expect(Math.hypot(node.x / TILE_SIZE - plot.x, node.y / TILE_SIZE - plot.z)).toBeGreaterThanOrEqual(4.25);
      }
      // Blade sweep plus hub depth at the ten-degree turn toward Elaris.
      const a = Math.PI / 18;
      const depth = 3.91 * Math.cos(a) + 5.9 * Math.sin(a);
      expect(depth).toBeLessThan(5.5);
      expect(5.9 * Math.cos(a) + 3.91 * Math.sin(a)).toBeLessThan(6.5);
      expect(Math.abs(plot.z - 85) - depth).toBeGreaterThan(3);
    }
  }
});

it('omits both outlines when the player has cleared the search strip', () => {
  const state = reach(731);
  delete state.currentArea.verdantMill;
  state.currentArea.landClearingTiles = Array.from({ length: 18 * 33 }, (_, i) =>
    (22 + i % 18) + ',' + (69 + Math.floor(i / 18)));
  expect(millOptions(731, state)).toEqual({ north: null, south: null });
  enterWorldArea(state, 0, 0);
  enterWorldArea(state, 1, 0);
  expect(state.currentArea.verdantMill).toBeNull();
});

it('keeps the original plot across harvest, area swaps, a drop and a save reload', () => {
  const state = reach(DEFAULT_WORLD_SEED);
  const site = state.currentArea.verdantMill!;
  const plot = millPlot(site);
  expect(plot).toEqual({ x: 32.5, z: 76.5, facing: 1 });
  state.resourceNodes = [];
  state.groundDrops.push({ id: 'mill-drop', resource: 'wood', amount: 1, x: plot.x * 16, y: (plot.z + 4) * 16, expiresAtTick: null });
  enterWorldArea(state, 0, 0);
  const saved = JSON.stringify({ meta: { saveVersion: SAVE_SCHEMA_VERSION, worldGenVersion: WORLD_GEN_VERSION,
    contentVersion: CONTENT_VERSION, appVersion: APP_VERSION, savedAt: 1 }, state });
  const restored = migrateToCurrent(JSON.parse(saved)).save.state;
  expect(previewAreaActivation(restored, describeArea(state.seed, 1, 0)).currentArea.verdantMill).toEqual(site);
  expect(canonicalizeGameState(restored)).toEqual(canonicalizeGameState(state));
  enterWorldArea(restored, 1, 0);
  expect(restored.currentArea.verdantMill).toEqual(site);
  expect(restored.groundDrops).toEqual(state.visitedAreas['1,0']!.groundDrops);
  const invalid = JSON.parse(saved);
  invalid.state.visitedAreas['1,0'].verdantMill.tileX = 79;
  expect(() => migrateToCurrent(invalid)).toThrow(/mill site/);
});

it('redirects a teleporter aimed into the tower without visiting the destination', () => {
  const state = createInitialState(DEFAULT_WORLD_SEED);
  const target = { areaX: 1, areaY: 0, tileX: 32, tileY: 76 };
  const landing = teleportLanding(state, target)!;
  expect(landing).not.toEqual(target);
  expect(state.visitedAreas['1,0']).toBeUndefined();
  enterWorldArea(state, 1, 0);
  expect(wildernessGroundBlocked(state.seed, state.currentArea, landing.tileX + .5, landing.tileY + .5)).toBe(false);
  expect(teleportLanding(state, target)).toEqual(landing);
});

it('leaves a player loading a pre-mill save clear of both tower and sails', () => {
  const state = reach(DEFAULT_WORLD_SEED);
  delete state.currentArea.verdantMill;
  Object.assign(state.player, { x: 32.5 * TILE_SIZE, y: 76.5 * TILE_SIZE });
  reconcileVerdantMill(state);
  const selected = state.currentArea.verdantMill;
  expect(selected).not.toEqual({ tileX: 32, tileY: 76 });
  expect(wildernessGroundBlocked(state.seed, state.currentArea, 32.5, 76.5)).toBe(false);
  state.player.x = TILE_SIZE;
  reconcileVerdantMill(state);
  expect(state.currentArea.verdantMill).toEqual(selected);
});

it('keeps the tower solid to players, jumps, wildlife, new spawns and construction', () => {
  const state = reach(DEFAULT_WORLD_SEED), move = createGridMovementState();
  const plot = millPlot(state.currentArea.verdantMill!);
  expect(wildernessGroundBlocked(state.seed, state.currentArea, plot.x, plot.z)).toBe(true);
  expect(isTerrainSpawnable(state.seed, state.currentArea, plot.x * 16, plot.z * 16)).toBe(false);
  expect(validatePlacement(state, [], buildableById('workbench'), 25, 76)).toMatchObject({ ok: false, message: expect.stringContaining('windmill') });
  Object.assign(state.player, { x: plot.x * 16, y: (plot.z + 4) * 16 });
  let peak = 0;
  for (let tick = 0; tick < 90; tick++) {
    if (tick === 12) requestJump(move);
    stepMovement(state, { x: 0, y: -1, continuous: true, slow: false }, 1000 / 60, move);
    peak = Math.max(peak, state.player.elevation ?? 0);
    expect(state.player.y / 16 - plot.z).toBeGreaterThan(2.4);
  }
  expect(peak).toBeGreaterThan(0);
  expect(state.player.y / 16 - plot.z).toBeLessThan(3.2);
});
