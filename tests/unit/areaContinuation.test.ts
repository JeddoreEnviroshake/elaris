import { describe, expect, it } from 'vitest';
import { continuationRegions, AREA_CONTINUATION_DEPTH } from '../../src/three/areaContinuation';
import { areaApproachLabels } from '../../src/presentation/areaApproach';
import { createInitialState } from '../../src/simulation/state';
import { describeArea, enterWorldArea, previewAreaActivation, previewAreaResourceNodes } from '../../src/simulation/areas';
import { TILE_SIZE, WORLD_TILES, WORLD_PX } from '../../src/config/platform';
import { isRoadTile } from '../../src/content/roads';
import { terrainAllows, terrainAt } from '../../src/simulation/landscape';
import { createGridMovementState, stepMovement } from '../../src/simulation/commands';

describe('area approaches', () => {
  it('announces nearby destinations away from roads and clears in the interior', () => {
    const state = createInitialState(42);
    state.player.x = 151 * TILE_SIZE; state.player.y = 40 * TILE_SIZE;
    expect(areaApproachLabels(state)).toEqual(['East: Verdant Reach ahead']);
    state.player.x = 80 * TILE_SIZE;
    expect(areaApproachLabels(state)).toEqual([]);
    state.player.x = 159 * TILE_SIZE; state.player.y = 2 * TILE_SIZE;
    expect(areaApproachLabels(state)).toHaveLength(2);
  });

  it('uses the ruined town name and never advertises travel outside the world', () => {
    const state = createInitialState(42);
    enterWorldArea(state, 1, 0); state.player.x = TILE_SIZE; state.player.y = 40 * TILE_SIZE;
    state.restoration.fallenAtTick = 1;
    expect(areaApproachLabels(state)).toEqual(['West: Ruins of Elaris ahead']);
    enterWorldArea(state, 3, 3); state.player.x = 159 * TILE_SIZE; state.player.y = 159 * TILE_SIZE;
    expect(areaApproachLabels(state)).toEqual([]);
  });

  it('previews all eight neighboring strips without generating or visiting them', () => {
    const state = createInitialState(42);
    const before = JSON.stringify(state);
    const regions = continuationRegions(state);
    expect(regions).toHaveLength(8);
    const east = regions.find(region => region.dx === 1 && region.dy === 0)!;
    expect(east.area.name).toBe('Verdant Reach');
    expect([east.minX, east.maxX, east.minY, east.maxY]).toEqual([0, AREA_CONTINUATION_DEPTH, 0, WORLD_TILES]);
    expect(regions.find(region => region.dx === -1 && region.dy === -1)).toMatchObject({
      minX: WORLD_TILES - AREA_CONTINUATION_DEPTH, minY: WORLD_TILES - AREA_CONTINUATION_DEPTH,
    });
    expect(JSON.stringify(state)).toBe(before);
    state.currentArea = describeArea(state.seed, 3, 3);
    expect(continuationRegions(state)).toHaveLength(3);
  });

  it('previews a neighbour\'s trees and rocks exactly as a first visit generates them, without visiting', () => {
    const state = createInitialState(42);
    const east = describeArea(state.seed, 1, 0);
    const before = JSON.stringify(state);
    const preview = previewAreaResourceNodes(state, east);
    expect(preview.length).toBeGreaterThan(20);
    expect(JSON.stringify(state)).toBe(before);
    expect(state.visitedAreas[east.key]).toBeUndefined();

    enterWorldArea(state, 1, 0);
    const visited = state.resourceNodes.map(({ id, kind, x, y }) => ({ id, kind, x, y }));
    expect(preview.map(({ id, kind, x, y }) => ({ id, kind, x, y }))).toEqual(visited);
    // Once visited, the preview is the saved state, including felled trees.
    state.resourceNodes[0]!.hp = 0;
    enterWorldArea(state, 0, 0);
    expect(previewAreaResourceNodes(state, east)[0]!.hp).toBe(0);
  });

  it('previews every live slice an activation would load, without visiting', () => {
    const state = createInitialState(42);
    const east = describeArea(state.seed, 1, 0);
    const before = JSON.stringify(state);
    const preview = previewAreaActivation(state, east);
    expect(JSON.stringify(state)).toBe(before);

    enterWorldArea(state, 1, 0);
    const live = {
      currentArea: state.currentArea, resourceNodes: state.resourceNodes, wildCreatures: state.wildCreatures,
      groundDrops: state.groundDrops, containers: state.containers, buildings: state.buildings, raiders: state.raiders,
    };
    expect(JSON.parse(JSON.stringify(preview))).toEqual(JSON.parse(JSON.stringify(live)));
    // A visited region previews its saved arrays themselves.
    enterWorldArea(state, 0, 0);
    expect(previewAreaActivation(state, east).resourceNodes).toBe(state.visitedAreas[east.key]!.resourceNodes);
  });

  it('connects settlement roads through wilderness with identical traversable edge tiles', () => {
    for (const y of [-3, -2, 0, 2, 3]) for (let x = -3; x < 3; x++) {
      const left = describeArea(42, x, y), right = describeArea(42, x + 1, y);
      for (let row = 83; row <= 86; row++) {
        expect(isRoadTile(left.key, WORLD_TILES - 1, row)).toBe(true);
        expect(isRoadTile(right.key, 0, row)).toBe(true);
        expect(terrainAllows(terrainAt(42, left, WORLD_TILES - 1, row), 'foot')).toBe(true);
        expect(terrainAllows(terrainAt(42, right, 0, row), 'foot')).toBe(true);
      }
    }
  });

  it('still crosses an ordinary walkable border away from the road', () => {
    const state = createInitialState(42);
    const destination = describeArea(42, 1, 0);
    const row = Array.from({ length: 55 }, (_, i) => i + 20).find(y =>
      terrainAt(42, state.currentArea, 159, y) === 'ground' && terrainAt(42, destination, 0, y) === 'ground')!;
    expect(row).toBeDefined();
    expect(isRoadTile(state.currentArea.key, 159, row)).toBe(false);
    state.player.x = WORLD_PX - TILE_SIZE / 2 - 1; state.player.y = (row + .5) * TILE_SIZE;
    const movement = createGridMovementState();
    for (let i = 0; i < 30 && state.currentArea.key === '0,0'; i++) {
      stepMovement(state, { x: 1, y: 0, slow: false, continuous: true }, 50, movement);
    }
    expect(state.currentArea.key).toBe('1,0');
  });
});
