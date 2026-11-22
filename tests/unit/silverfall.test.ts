import { describe, expect, it } from 'vitest';
import { SILVERFALL, silverfallPlatforms } from '../../src/content/silverfall';
import { createInitialState, type GameState } from '../../src/simulation/state';
import { enterWorldArea } from '../../src/simulation/areas';
import { createGridMovementState, requestJump, stepMovement, type GridMovementState } from '../../src/simulation/commands';
import { nearbySilverfallInteraction, performSilverfallInteraction, worldPlatforms } from '../../src/simulation/silverfall';
import { floorAt, buildVerticalIndex } from '../../src/simulation/verticalMovement';
import { terrainAt } from '../../src/simulation/landscape';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { SAVE_SCHEMA_VERSION, WORLD_GEN_VERSION, CONTENT_VERSION } from '../../src/config/versions';
import { buildableById, placeBuilding } from '../../src/simulation/gameplayCommands';
import { storageBoxContents } from '../../src/simulation/storageBox';

function world() {
  const state = createInitialState(731); enterWorldArea(state, 0, -1);
  state.resourceNodes = []; state.wildCreatures = []; state.raiders = [];
  state.gameBalance.outlands.sitesPerArea = 0;
  state.player.x = 62 * 16; state.player.y = 127 * 16;
  return { state, movement: createGridMovementState() };
}
function tick(state: GameState, movement: GridMovementState, x = 0, y = 0, count = 1) {
  for (let i = 0; i < count; i++) stepMovement(state, { x, y, slow: false, continuous: true }, 1000 / 60, movement);
}
function walk(state: GameState, movement: GridMovementState, x: number, y: number) {
  for (const [axis, target] of [['x', x * 16], ['y', y * 16]] as const) {
    const direction = Math.sign(target - state.player[axis]); let count = 0;
    while ((target - state.player[axis]) * direction > 1 && count++ < 1400) tick(state, movement, axis === 'x' ? direction : 0, axis === 'y' ? direction : 0);
    expect(Math.abs(state.player[axis] - target), `walk to ${x},${y} (${axis})`).toBeLessThanOrEqual(2);
  }
  tick(state, movement, 0, 0, 3);
}
const portable = (state: GameState, version = SAVE_SCHEMA_VERSION) => ({ meta: { saveVersion: version, worldGenVersion: WORLD_GEN_VERSION, contentVersion: CONTENT_VERSION, appVersion: 'test', savedAt: 1 }, state });

describe('Silverfall surface adventure', () => {
  it('walks all three terraces, recovers a missed jump, crosses both ways, discovers the ruins and opens a lasting return route', () => {
    const { state, movement } = world();
    walk(state, movement, 62, 116); expect(state.player.elevation).toBe(2200);
    walk(state, movement, 62, 110); walk(state, movement, 37, 110); walk(state, movement, 37, 90); expect(state.player.elevation).toBe(4400);
    walk(state, movement, 37, 76); walk(state, movement, 46, 76); walk(state, movement, 46, 63); expect(state.player.elevation).toBe(6600);
    walk(state, movement, 46, 52); walk(state, movement, 86, 52);
    const hp = state.player.hp, inventory = { ...state.inventory };
    for (let i = 0; i < 100; i++) {
      const x = state.player.x; tick(state, movement, 1, 0);
      if (state.player.x < x) break;
    }
    expect(state.player.x / 16).toBeLessThan(87); expect(state.player.elevation).toBe(6600);
    expect(state.player.hp).toBe(hp); expect(state.inventory).toEqual(inventory);
    requestJump(movement); walk(state, movement, 90, 52); tick(state, movement, 0, 0, 50);
    expect(state.player.elevation).toBe(6600);
    walk(state, movement, 89, 52); requestJump(movement); walk(state, movement, 85, 52); tick(state, movement, 0, 0, 50);
    expect(state.player.elevation).toBe(6600);
    walk(state, movement, 86, 52); requestJump(movement); walk(state, movement, 90, 52); tick(state, movement, 0, 0, 50);
    walk(state, movement, 119, 52); walk(state, movement, 119, 66);
    const before = state.coins;
    expect(performSilverfallInteraction(state).ok).toBe(true); expect(state.coins).toBe(before + 120);
    performSilverfallInteraction(state); expect(state.coins).toBe(before + 120);
    walk(state, movement, 124, 50);
    expect(nearbySilverfallInteraction(state)?.id).toBe('open-passage');
    performSilverfallInteraction(state);
    const restored = migrateToCurrent(JSON.parse(JSON.stringify(portable(state)))).save.state;
    expect(restored.silverfall).toEqual({ surveyed: true, shortcutOpen: true });
    expect(performSilverfallInteraction(restored).moved).toBe(true);
    expect(restored.player.y).toBe(137 * 16); expect(restored.player.elevation ?? 0).toBe(0);
    expect(performSilverfallInteraction(restored).moved).toBe(true); expect(restored.player.elevation).toBe(6600);
    enterWorldArea(restored, 0, 0); enterWorldArea(restored, 0, -1);
    expect(restored.silverfall?.shortcutOpen).toBe(true);
  });

  it('makes terrace faces solid, preserves an actual aqueduct underpass, and recovers a reload in its break', () => {
    const { state, movement } = world();
    state.player.x = 27.5 * 16; state.player.y = 110 * 16;
    tick(state, movement, 1, 0, 40); expect(state.player.x).toBeLessThanOrEqual(32 * 16);
    state.player.x = 80 * 16; state.player.y = 52 * 16; delete state.player.elevation; delete state.player.verticalVelocity;
    tick(state, createGridMovementState(), 0, 0, 10);
    expect(state.player.elevation ?? 0).toBe(0);
    state.player.x = 87.5 * 16; tick(state, createGridMovementState(), 0, 0, 10);
    expect(state.player.x).toBe(86 * 16); expect(state.player.elevation).toBe(6600);
  });

  it('retains legacy buildings, storage and flat dry plots in both active and saved areas', () => {
    const { state } = world();
    state.buildings = [{ id: 'old-home', definitionId: 'wood-wall', tileX: 42, tileY: 108, boundaryEdge: 'north' },
      { id: 'lake-store', definitionId: 'field-cache', tileX: 112, tileY: 103, storage: { ...state.inventory, wood: 9 } }];
    storageBoxContents(state.buildings[1]!);
    const buildings = structuredClone(state.buildings);
    const { save } = migrateToCurrent(portable(state, 110));
    expect(save.state.buildings).toEqual(buildings);
    expect(terrainAt(731, save.state.currentArea, 112, 103)).toBe('ground');
    const index = buildVerticalIndex([], worldPlatforms(save.state));
    expect(floorAt(index, 42.5 * 16, 108.5 * 16, 10000).top).toBe(0);
    expect(floorAt(index, 50 * 16, 108.5 * 16, 10000).top).toBe(2200);
    enterWorldArea(state, 0, 0);
    const migrated = migrateToCurrent(portable(state, 110)).save.state;
    expect(migrated.visitedAreas[SILVERFALL.areaKey]!.buildings).toEqual(buildings);
    expect(migrated.visitedAreas[SILVERFALL.areaKey]!.landClearingTiles).toContain('112,103');
  });

  it('keeps the route free of new construction and the lake usable by boat', () => {
    const { state } = world(); state.inventory.wood = 999;
    expect(placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 110).ok).toBe(false);
    expect(terrainAt(731, state.currentArea, 112, 103)).toBe('deep-water');
    state.player.x = 112 * 16; state.player.y = 103 * 16; state.player.traversalMode = 'boat';
    const movement = createGridMovementState(); tick(state, movement, 1, 0, 20);
    expect(state.player.x).toBeGreaterThan(112 * 16); expect(state.player.elevation ?? 0).toBe(0);
    expect(silverfallPlatforms().length).toBeGreaterThan(30);
  });
});
