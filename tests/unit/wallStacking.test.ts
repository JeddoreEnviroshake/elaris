import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createInitialState } from '../../src/simulation/state';
import { buildableById, placeBuilding, removeBuilding, damageStructure, undoBuildingPlacement } from '../../src/simulation/gameplayCommands';
import { boundaryEdgeKey, buildOccupancy } from '../../src/simulation/environmentProgress';
import { placeBuildBatch } from '../../src/simulation/batchBuilding';
import { BuildModeController } from '../../src/scenes/buildMode';
import { placeConstruction } from '../../src/three/constructionArt';
import { WALL_BLOCK_HEIGHT, wallBuildRayTarget } from '../../src/simulation/wallStacking';
import { firstPersonBuildPoint } from '../../src/three/firstPersonView';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { SAVE_VERSION } from '../../src/persistence/types';
import { isBuildingBoundaryStepBlocked, isBuildingBoundaryCrossingBlocked, solidBoundaryBetween } from '../../src/simulation/buildingCollision';

function setup() {
  const state = createInitialState(1234);
  state.player.x = 40 * 16; state.player.y = 41 * 16;
  state.resourceNodes = [];
  state.inventory.wood = 20; state.inventory.stone = 20;
  state.unlockedItemIds.push('wood-wall', 'stone-wall', 'wood-door', 'wood-fence');
  return state;
}

describe('stacked wall blocks', () => {
  it('aims at wall faces and tops in overhead and first-person views', () => {
    const state = setup();
    for (let level = 0; level < 3; level++) placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'north' });
    expect(wallBuildRayTarget(state.buildings, { x: 40.5, y: 8, z: 40 }, { x: 0, y: -1, z: 0 }, 10)).toEqual({ x: 40.5, y: 40 });
    expect(firstPersonBuildPoint({ x: 40.5, y: 42 }, 0, 0, 5, state.buildings)).toEqual({ x: 40.5, y: 40 });
    expect(wallBuildRayTarget(state.buildings, { x: 45, y: 8, z: 40 }, { x: 0, y: -1, z: 0 }, 10)).toBeNull();
    expect(wallBuildRayTarget(state.buildings, { x: 40.5, y: 8, z: 40 }, { x: 0, y: 1, z: 0 }, 10)).toBeNull();
  });
  it('stacks different materials on equivalent shared edges and keeps ground occupancy on the base', () => {
    const state = setup();
    const base = placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'north' }).building!;
    const middle = placeBuilding(state, state.buildings, buildableById('stone-wall'), 40, 39, { boundaryEdge: 'south' }).building!;
    const top = placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'west', rotated: true }).building!;
    expect([base.wallLevel, middle.wallLevel, top.wallLevel]).toEqual([0, 1, 2]);
    expect(state.inventory.wood).toBe(18); expect(state.inventory.stone).toBe(17);
    expect(buildOccupancy(state.buildings).boundaries.get(boundaryEdgeKey(40, 40, 'north'))).toBe(base);
    const root = new THREE.Group(); placeConstruction(root, top);
    expect(root.position.toArray()).toEqual([40.5, 2 * WALL_BLOCK_HEIGHT, 40]);
    expect(placeBuilding(state, state.buildings, buildableById('wood-door'), 40, 40, { boundaryEdge: 'north' }).ok).toBe(false);
  });

  it('stacks walls above two-block doors while keeping the doorway passable', () => {
    for (const material of ['thatch', 'wood', 'stone', 'metal'] as const) {
      const state = setup();
      state.inventory.fiber = 20; state.inventory['iron-ingot'] = 20;
      const doorId = `${material}-door` as const;
      state.unlockedItemIds.push(doorId);
      const door = placeBuilding(state, state.buildings, buildableById(doorId), 40, 40, { boundaryEdge: 'west' }).building!;
      expect(door).toBeDefined();
      const controller = new BuildModeController(state, { onValidity: vi.fn(), onPlaced: vi.fn(), onUndo: vi.fn(), onUndoAvailable: vi.fn(), onBuildingLongPress: vi.fn(), onDeleteTarget: vi.fn() });
      controller.startPlacing('wood-wall');
      controller.moveGhostToWorld(40 * 16, 40.5 * 16);
      expect(controller.getPresentationState()).toMatchObject({ wallLevel: 2, valid: true });
      expect(controller.confirm(false)).toBe(true); // Set start
    expect(controller.confirm(false)).toBe(true);
      const top = state.buildings[1]!;
      expect(top.wallLevel).toBe(2);
      expect(buildOccupancy(state.buildings).boundaries.get(boundaryEdgeKey(40, 40, 'west'))).toBe(door);
      expect(isBuildingBoundaryStepBlocked(state.buildings, 39 * 16 + 15, 40.5 * 16, 40 * 16, 40.5 * 16)).toBe(false);
      // The approach must also stay clear of the elevated wall's footprint.
      expect(isBuildingBoundaryStepBlocked(state.buildings, 39 * 16 + 8, 40.5 * 16, 39 * 16 + 9, 40.5 * 16)).toBe(false);
      expect(isBuildingBoundaryCrossingBlocked(state.buildings, 39.5 * 16, 40.5 * 16, 1, 0)).toBe(false);
      expect(solidBoundaryBetween(state.buildings, 39.5 * 16, 40.5 * 16, 40.5 * 16, 40.5 * 16)).toBeNull();
      expect(wallBuildRayTarget([door], { x: 40, y: 8, z: 40.5 }, { x: 0, y: -1, z: 0 }, 10)).toEqual({ x: 40, y: 40.5 });
      expect(placeBuilding(state, state.buildings, buildableById(doorId), 40, 40, { boundaryEdge: 'west' }).ok).toBe(false);
      expect(removeBuilding(state, door.id).ok).toBe(true);
      expect(top.wallLevel).toBe(0);
    }
  });

  it('never stacks onto fences and never charges for failed or unaffordable placements', () => {
    for (const id of ['wood-fence'] as const) {
      const state = setup();
      placeBuilding(state, state.buildings, buildableById(id), 40, 40, { boundaryEdge: 'north' });
      const wood = state.inventory.wood;
      expect(placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'north' }).ok).toBe(false);
      expect(state.inventory.wood).toBe(wood);
    }
    const state = setup();
    placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'north' });
    state.inventory.wood = 0;
    expect(placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'north' }).ok).toBe(false);
    expect(state.buildings).toHaveLength(1);
  });

  it('settles remaining blocks when Undo, demolition, or damage removes a lower block', () => {
    for (const remove of [removeBuilding, undoBuildingPlacement, (state: ReturnType<typeof setup>, id: string) => damageStructure(state, id, 999999)]) {
      const state = setup();
      const blocks = Array.from({ length: 3 }, () => placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, 40, { boundaryEdge: 'north' }).building!);
      expect(remove(state, blocks[0]!.id).ok).toBe(true);
      expect(state.buildings.map(block => block.wallLevel)).toEqual([0, 1]);
      expect(buildOccupancy(state.buildings).boundaries.get(boundaryEdgeKey(40, 40, 'north'))?.id).toBe(blocks[1]!.id);
    }
  });

  it('previews the next block above a wall and returns to its height after Undo', () => {
    const state = setup();
    const callbacks = { onValidity: vi.fn(), onPlaced: vi.fn(), onUndo: vi.fn(), onUndoAvailable: vi.fn(), onBuildingLongPress: vi.fn(), onDeleteTarget: vi.fn() };
    const controller = new BuildModeController(state, callbacks);
    controller.startPlacing('wood-wall');
    controller.moveGhostToWorld(40.5 * 16, 40 * 16);
    expect(controller.getPresentationState()).toMatchObject({ wallLevel: 0, valid: true });
    expect(controller.confirm(false)).toBe(true); // Set start
    expect(controller.confirm(false)).toBe(true);
    expect(controller.getPresentationState()).toMatchObject({ wallLevel: 1, valid: true });
    expect(controller.confirm(false)).toBe(true); // Set start
    expect(controller.confirm(false)).toBe(true);
    expect(controller.getPresentationState()).toMatchObject({ wallLevel: 2, valid: true });
    expect(controller.undoLastPlacement()).toBe(true);
    expect(controller.getPresentationState()).toMatchObject({ wallLevel: 1, valid: true });
  });

  it('stacks a batch on existing walls and round-trips its heights through save validation', () => {
    const state = setup();
    const requests = [40, 41].map(tileX => ({ definitionId: 'wood-wall' as const, tileX, tileY: 40, boundaryEdge: 'north' as const }));
    expect(placeBuildBatch(state, requests).ok).toBe(true);
    expect(placeBuildBatch(state, requests).ok).toBe(true);
    expect(state.buildings.map(block => block.wallLevel)).toEqual([0, 0, 1, 1]);
    const save = { meta: { saveVersion: SAVE_VERSION, worldGenVersion: 13, contentVersion: 73, appVersion: 'test', savedAt: 1 }, state };
    expect(migrateToCurrent(JSON.parse(JSON.stringify(save))).save.state.buildings).toEqual(state.buildings);
    const legacy = structuredClone(save); legacy.meta.saveVersion = 99;
    legacy.state.buildings = legacy.state.buildings.slice(0, 2);
    for (const building of legacy.state.buildings) delete building.wallLevel;
    const loaded = migrateToCurrent(legacy);
    expect(loaded.migrated).toBe(true);
    expect(loaded.save.state.buildings.every(block => (block.wallLevel ?? 0) === 0)).toBe(true);
    const invalid = structuredClone(save); invalid.state.buildings[0]!.wallLevel = -1;
    expect(() => migrateToCurrent(invalid)).toThrow('invalid wall height');
  });
});
