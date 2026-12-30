import { describe, expect, it } from 'vitest';
import { STILLWATER_CAUSEWAY } from '../../src/content/stillwaterCauseway';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { enterWorldArea } from '../../src/simulation/areas';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';
import { terrainAt, terrainWithoutBridgesAt } from '../../src/simulation/landscape';
import { createInitialState } from '../../src/simulation/state';
import { StillwaterCausewayArt } from '../../src/three/stillwaterCausewayArt';
import { TILE_SIZE } from '../../src/config/platform';

describe('Stillwater Lantern Causeway', () => {
  it('joins the trade road to the chapel board across marsh water', () => {
    for (const seed of [0, 42, 731]) {
      const state = createInitialState(seed);
      enterWorldArea(state, -1, 3);
      state.wildCreatures = [];
      expect(terrainWithoutBridgesAt(seed, state.currentArea, 78, 80)).toBe('deep-water');
      expect(terrainAt(seed, state.currentArea, 78, 80)).toBe('bridge');
      expect(terrainAt(seed, state.currentArea, 81, 80)).toBe('shallow-water');
      state.player.x = 78.5 * TILE_SIZE;
      state.player.y = 85.5 * TILE_SIZE;
      const movement = createGridMovementState();
      for (let i = 0; i < 1200 && state.player.y > 76.75 * TILE_SIZE; i++) {
        stepMovement(state, { x: 0, y: -1, continuous: true, slow: true }, 1000 / 60, movement);
      }
      expect(state.player.y / TILE_SIZE).toBeLessThanOrEqual(76.75);
    }
  });

  it('shows the Reedlight at dusk and lets it retreat when approached', () => {
    const state = createInitialState(731);
    enterWorldArea(state, -1, 3);
    state.player.x = 78.5 * TILE_SIZE;
    state.player.y = 82 * TILE_SIZE;
    const art = new StillwaterCausewayArt(state);
    const reedlight = art.root.getObjectByName('stillwater.reedlight')!;
    expect(art.root.getObjectByName('stillwater.bronze')).toBeDefined();
    art.update(state, 'safe', .5, 0, true);
    expect(reedlight.visible).toBe(false);
    art.update(state, 'safe', .8, 0, true);
    expect(reedlight.visible).toBe(true);
    state.player.x = reedlight.position.x * TILE_SIZE;
    state.player.y = reedlight.position.z * TILE_SIZE;
    art.update(state, 'safe', .8, 0, true);
    expect(reedlight.visible).toBe(false);
    state.player.x = 78.5 * TILE_SIZE;
    art.update(state, 'danger', 1, 0, true);
    expect(reedlight.visible).toBe(false);
  });

  it('fits around old property and moves affected resource nodes without resetting them', () => {
    const state = createInitialState(731);
    enterWorldArea(state, -1, 3);
    state.buildings = [{ id: 'old-bank-cache', definitionId: 'field-cache', tileX: 74, tileY: 80 }];
    const node = state.resourceNodes[0]!;
    node.x = 78.5 * TILE_SIZE;
    node.y = 80.5 * TILE_SIZE;
    const unaffected = structuredClone(state.resourceNodes[1]!);
    const result = migrateToCurrent({
      meta: { saveVersion: 135, contentVersion: 105, worldGenVersion: 22, appVersion: 'test', savedAt: 1 }, state,
    }).save.state;
    expect(result.currentArea.key).toBe(STILLWATER_CAUSEWAY.areaKey);
    expect(result.buildings).toEqual(state.buildings);
    expect(result.restoration).toEqual(state.restoration);
    expect(terrainAt(state.seed, result.currentArea, 74, 80)).toBe('ground');
    const moved = result.resourceNodes.find(candidate => candidate.id === node.id)!;
    expect(moved.y !== node.y || moved.x !== node.x).toBe(true);
    expect(moved).toMatchObject({ ...node, x: moved.x, y: moved.y });
    expect(result.resourceNodes.find(candidate => candidate.id === unaffected.id)).toEqual(unaffected);
  });
});
