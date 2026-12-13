import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildableById } from '../../src/content/buildingParts';
import { createInitialState } from '../../src/simulation/state';
import { ceilingBuildRayTarget, ceilingPlacementLevel, unsupportedCeilings } from '../../src/simulation/ceilingSupport';
import { firstPersonBuildPoint } from '../../src/three/firstPersonView';
import { placeBuilding, validatePlacement, removeBuilding, undoBuildingPlacement, damageStructure } from '../../src/simulation/gameplayCommands';
import { environments, buildOccupancy } from '../../src/simulation/environmentProgress';
import { BuildModeController } from '../../src/scenes/buildMode';
import { ConstructionArt, placeConstruction } from '../../src/three/constructionArt';
import { migrateToCurrent } from '../../src/persistence/migrations';
import { SAVE_VERSION } from '../../src/persistence/types';
import { CONTENT_VERSION } from '../../src/config/versions';
import { upgradeBuildingMaterial } from '../../src/simulation/partUpgrades';

function setup() {
  const state = createInitialState(1234);
  state.player.x = 40 * 16; state.player.y = 41 * 16;
  state.resourceNodes = [];
  state.inventory.wood = 100; state.inventory.stone = 100;
  state.unlockedItemIds.push('wood-wall', 'wood-ceiling', 'stone-ceiling');
  return state;
}
function wall(state: ReturnType<typeof setup>, x = 40, y = 40) {
  return placeBuilding(state, state.buildings, buildableById('wood-wall'), x, y, { boundaryEdge: 'west' }).building!;
}
function ceiling(state: ReturnType<typeof setup>, x = 40, y = 40) {
  return placeBuilding(state, state.buildings, buildableById('wood-ceiling'), x, y);
}

describe('ceilings supported by walls', () => {
  it('supports ceilings at the top of every two-block door and protects their support', () => {
    for (const material of ['thatch', 'wood', 'stone', 'metal'] as const) {
      const state = setup();
      const doorId = `${material}-door` as const;
      state.unlockedItemIds.push(doorId);
      state.inventory.fiber = 20; state.inventory['iron-ingot'] = 20;
      const door = placeBuilding(state, state.buildings, buildableById(doorId), 40, 40, { boundaryEdge: 'west' }).building!;
      expect(ceilingPlacementLevel(state.buildings, 39, 40)).toBe(2);
      const roof = ceiling(state).building!;
      expect(roof.ceilingLevel).toBe(2);
      expect(unsupportedCeilings(state.buildings)).toEqual([]);
      expect(ceiling(state).ok).toBe(false);
      expect(removeBuilding(state, door.id).ok).toBe(false);
      expect(undoBuildingPlacement(state, door.id).ok).toBe(false);
      expect(removeBuilding(state, roof.id).ok).toBe(true);
      expect(undoBuildingPlacement(state, door.id).ok).toBe(true);
    }
  });
  it('aims at the ceiling plane from above or below instead of placing on the ground behind it', () => {
    const state = setup(); wall(state); wall(state);
    expect(ceilingBuildRayTarget(state.buildings, { x: 40.5, y: 8, z: 40.5 }, { x: 0, y: -1, z: 0 }, 10)).toEqual({ x: 40.5, y: 40.5 });
    expect(ceilingBuildRayTarget(state.buildings, { x: 40.5, y: 1.5, z: 40.5 }, { x: 0, y: 1, z: 0 }, 5)).toEqual({ x: 40.5, y: 40.5 });
    const point = firstPersonBuildPoint({ x: 40.5, y: 40.9 }, 0, 60, 5, [], state.buildings);
    expect(Math.floor(point.x)).toBe(40); expect(Math.floor(point.y)).toBe(40);
    expect(ceilingBuildRayTarget(state.buildings, { x: 40.5, y: 1.5, z: 40.5 }, { x: 0, y: 0, z: 1 }, 5)).toBeNull();
  });
  it('requires a continuous orthogonal connection, rejecting floating and diagonal tiles', () => {
    const state = setup();
    expect(ceiling(state)).toMatchObject({ ok: false, message: expect.stringContaining('wall within 10') });
    wall(state);
    expect(ceiling(state, 42).ok).toBe(false);
    expect(ceiling(state).building?.ceilingLevel).toBe(1);
    expect(ceiling(state, 41, 41).ok).toBe(false);
    expect(ceiling(state, 41).ok).toBe(true);
    expect(ceiling(state, 41, 41).ok).toBe(true);
    expect(unsupportedCeilings(state.buildings)).toEqual([]);
  });

  it('allows exactly ten steps from a wall, then needs a second supporting wall to span farther', () => {
    const state = setup(); wall(state);
    for (let x = 40; x < 50; x++) {
      state.player.x = (x + .5) * 16;
      expect(ceiling(state, x).ok, `tile ${x}`).toBe(true);
    }
    const wood = state.inventory.wood;
    expect(ceilingPlacementLevel(state.buildings, 50, 40)).toBeNull();
    expect(ceiling(state, 50).ok).toBe(false);
    expect(state.inventory.wood).toBe(wood);
    wall(state, 51);
    expect(ceiling(state, 50).ok).toBe(true);
    expect(unsupportedCeilings(state.buildings)).toEqual([]);
  });

  it('counts the connected path rather than jumping across gaps or around long bends', () => {
    const state = setup(); wall(state);
    for (const [x, y] of [[40,40],[40,41],[40,42],[41,42],[42,42],[42,41]]) {
      expect(ceiling(state, x, y).ok).toBe(true);
    }
    expect(ceiling(state, 42, 40).ok).toBe(true);
    expect(ceiling(state, 44, 40).ok).toBe(false);
  });

  it('attaches at stacked wall height, preserves the lower floor and facilities, and prevents duplicate tiles', () => {
    const state = setup(); wall(state); wall(state); wall(state);
    state.buildings.push({ id: 'floor', definitionId: 'wood-floor', tileX: 40, tileY: 40 },
      { id: 'bench', definitionId: 'workbench', tileX: 40, tileY: 40 });
    const before = environments(state.buildings);
    const result = ceiling(state);
    expect(result).toMatchObject({ ok: true, building: { ceilingLevel: 3 } });
    expect(environments(state.buildings)).toEqual(before);
    expect(buildOccupancy(state.buildings).surfaces.get('40,40')?.id).toBe('floor');
    // Lower wall blocks can carry separate ceiling planes at the same X/Y.
    expect(ceiling(state).building?.ceilingLevel).toBe(2);
    expect(ceiling(state).building?.ceilingLevel).toBe(1);
    const wood = state.inventory.wood;
    expect(ceiling(state).ok).toBe(false);
    expect(state.inventory.wood).toBe(wood);
    expect(upgradeBuildingMaterial(state, result.building!.id).ok).toBe(true);
    expect(result.building).toMatchObject({ definitionId: 'stone-ceiling', ceilingLevel: 3 });
  });

  it('keeps ceiling chains at a matching wall height', () => {
    const state = setup(); wall(state); wall(state);
    expect(ceiling(state).building?.ceilingLevel).toBe(2);
    state.buildings.push({ id: 'low-roof', definitionId: 'wood-ceiling', tileX: 42, tileY: 40, ceilingLevel: 1 });
    expect(ceiling(state, 43).ok).toBe(false);
    expect(ceiling(state, 41).building?.ceilingLevel).toBe(2);
  });

  it('guards support removal and Undo, while permitting free-edge demolition and a second support', () => {
    const state = setup(); const support = wall(state);
    const first = ceiling(state).building!, second = ceiling(state, 41).building!;
    expect(removeBuilding(state, support.id)).toMatchObject({ ok: false, message: expect.stringContaining('ceiling') });
    expect(undoBuildingPlacement(state, first.id).ok).toBe(false);
    expect(removeBuilding(state, first.id).ok).toBe(false);
    expect(removeBuilding(state, second.id).ok).toBe(true);
    expect(undoBuildingPlacement(state, first.id).ok).toBe(true);
    expect(removeBuilding(state, support.id).ok).toBe(true);
  });

  it('salvages unsupported ceiling materials after combat destroys their wall', () => {
    const state = setup(); const support = wall(state);
    ceiling(state); ceiling(state, 41);
    expect(damageStructure(state, support.id, 999999).destroyed).toBe(true);
    expect(state.buildings).toEqual([]);
    expect(state.groundDrops.filter(drop => drop.resource === 'wood').reduce((sum, drop) => sum + drop.amount, 0)).toBe(2);
  });

  it('persists height, validates it, and grants matching ceilings to existing wall builders', () => {
    const state = setup(); wall(state); wall(state); ceiling(state);
    const envelope = { meta: { saveVersion: SAVE_VERSION, worldGenVersion: 13, contentVersion: CONTENT_VERSION, appVersion: 'test', savedAt: 1 }, state };
    expect(migrateToCurrent(JSON.parse(JSON.stringify(envelope))).save.state.buildings).toEqual(state.buildings);
    const invalid = structuredClone(envelope);
    invalid.state.buildings[2]!.ceilingLevel = 0;
    expect(() => migrateToCurrent(invalid)).toThrow();
    const legacy = structuredClone(envelope); legacy.meta.saveVersion = 100;
    legacy.state.unlockedItemIds = legacy.state.unlockedItemIds.filter(id => !id.endsWith('-ceiling'));
    const loaded = migrateToCurrent(legacy).save;
    expect(loaded.state.unlockedItemIds).toContain('wood-ceiling');
    expect(loaded.state.unlockedItemIds).not.toContain('metal-ceiling');
    expect(loaded.state.buildings).toEqual(state.buildings);
  });

  it('previews and renders the ceiling above the room with a solid underside', () => {
    const state = setup(); wall(state); wall(state);
    const controller = new BuildModeController(state, { onValidity: vi.fn(), onPlaced: vi.fn(), onUndo: vi.fn(), onUndoAvailable: vi.fn(), onBuildingLongPress: vi.fn(), onDeleteTarget: vi.fn() });
    controller.startPlacing('wood-ceiling'); controller.moveGhostToWorld(40.5 * 16, 40.5 * 16);
    expect(controller.getPresentationState()).toMatchObject({ layer: 'ceiling', ceilingLevel: 2, valid: true });
    expect(controller.confirm(false)).toBe(true); // Set start
    expect(controller.confirm(false)).toBe(true);
    const block = state.buildings.at(-1)!;
    const art = new ConstructionArt(), root = art.create(block);
    placeConstruction(root, block);
    expect(root.position.y).toBeCloseTo(2.2);
    const bounds = new THREE.Box3().setFromObject(root);
    expect(bounds.min.y).toBeGreaterThan(2);
    expect(bounds.getSize(new THREE.Vector3()).y).toBeLessThan(.15);
    expect(validatePlacement(state, state.buildings, buildableById('wood-floor'), 41, 40).message).not.toMatch(/Ceiling/);
    art.dispose();
  });
});
