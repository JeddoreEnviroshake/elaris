import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildableById } from '../../src/content/buildingParts';
import { createInitialState } from '../../src/simulation/state';
import { ceilingBuildRayHit, ceilingBuildRayTarget, ceilingPlacementLevel, unsupportedCeilings } from '../../src/simulation/ceilingSupport';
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
    expect(ceilingBuildRayTarget(state.buildings, { x: 40.5, y: 8, z: 40.5 }, { x: 0, y: -1, z: 0 }, 10)).toEqual({ x: 40.5, y: 40.5, level: 2 });
    expect(ceilingBuildRayTarget(state.buildings, { x: 40.5, y: 1.5, z: 40.5 }, { x: 0, y: 1, z: 0 }, 5)).toEqual({ x: 40.5, y: 40.5, level: 2 });
    const point = firstPersonBuildPoint({ x: 40.5, y: 40.9 }, 0, 60, 5, [], state.buildings);
    expect(Math.floor(point.x)).toBe(40); expect(Math.floor(point.y)).toBe(40);
    expect(ceilingBuildRayTarget(state.buildings, { x: 40.5, y: 1.5, z: 40.5 }, { x: 0, y: 0, z: 1 }, 5)).toBeNull();
  });
  it('requires a continuous orthogonal connection, rejecting floating and diagonal tiles', () => {
    const state = setup();
    expect(ceiling(state)).toMatchObject({ ok: false, message: expect.stringContaining('wall or pillar within 3') });
    wall(state);
    expect(ceiling(state, 42).ok).toBe(false);
    expect(ceiling(state).building?.ceilingLevel).toBe(1);
    expect(ceiling(state, 41, 41).ok).toBe(false);
    expect(ceiling(state, 41).ok).toBe(true);
    expect(ceiling(state, 41, 41).ok).toBe(true);
    expect(unsupportedCeilings(state.buildings)).toEqual([]);
  });

  it('allows exactly three steps from a wall, then needs a second supporting wall to span farther', () => {
    const state = setup(); wall(state);
    for (let x = 40; x < 43; x++) {
      state.player.x = (x + .5) * 16;
      expect(ceiling(state, x).ok, `tile ${x}`).toBe(true);
    }
    const wood = state.inventory.wood;
    expect(ceilingPlacementLevel(state.buildings, 43, 40)).toBeNull();
    expect(ceiling(state, 43).ok).toBe(false);
    expect(state.inventory.wood).toBe(wood);
    wall(state, 44);
    expect(ceiling(state, 43).ok).toBe(true);
    expect(unsupportedCeilings(state.buildings)).toEqual([]);
  });

  it('holds a one-storey ceiling on a pillar, three steps out, and protects it', () => {
    const state = setup(); state.unlockedItemIds.push('wood-pillar');
    state.player.x = 38.5 * 16; state.player.y = 38.5 * 16;
    const pillar = placeBuilding(state, state.buildings, buildableById('wood-pillar'), 40, 40);
    expect(pillar.ok).toBe(true);
    expect(ceilingPlacementLevel(state.buildings, 40, 40)).toBe(2);
    state.player.x = 40.5 * 16; state.player.y = 43.5 * 16;
    for (const x of [40, 41, 42]) expect(ceiling(state, x).building?.ceilingLevel, `tile ${x}`).toBe(2);
    expect(ceiling(state, 43).ok).toBe(false);
    expect(removeBuilding(state, pillar.building!.id).ok).toBe(false);
  });

  it('keeps ceilings from cutting through a pillar below its top', () => {
    const state = setup(); state.unlockedItemIds.push('wood-pillar');
    wall(state, 41);
    expect(ceiling(state, 40).building?.ceilingLevel).toBe(1);
    expect(placeBuilding(state, state.buildings, buildableById('wood-pillar'), 40, 40)).toMatchObject({ ok: false, message: expect.stringContaining('too low') });
    state.player.x = 38.5 * 16;
    expect(placeBuilding(state, state.buildings, buildableById('wood-pillar'), 41, 41).ok).toBe(true);
    expect(ceilingPlacementLevel(state.buildings, 41, 41, 1)).toBeNull();
  });

  it('leaves ceilings built under the old 10-step span standing and removable', () => {
    const state = setup(); wall(state);
    for (let x = 40; x < 46; x++) state.buildings.push({ id: `old-${x}`, definitionId: 'wood-ceiling', tileX: x, tileY: 40, ceilingLevel: 1 });
    expect(unsupportedCeilings(state.buildings).map(part => part.id)).toEqual(['old-43', 'old-44', 'old-45']);
    state.player.x = 45.5 * 16;
    expect(removeBuilding(state, 'old-45').ok).toBe(true);
  });

  it('counts the connected path rather than jumping across gaps or around long bends', () => {
    const state = setup(); wall(state);
    for (const [x, y] of [[40,40],[40,41],[41,41]]) {
      expect(ceiling(state, x, y).ok).toBe(true);
    }
    // (42,41) is three tiles from the wall as the crow flies but four along the chain.
    expect(ceiling(state, 42, 41).ok).toBe(false);
    expect(ceiling(state, 41, 40).ok).toBe(true);
    expect(ceiling(state, 43, 40).ok).toBe(false);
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

  it('snaps to any wall level the player aims at, not only the top one', () => {
    const state = setup(); wall(state); wall(state); wall(state);
    const place = (level: number, x = 40) => placeBuilding(state, state.buildings, buildableById('wood-ceiling'), x, 40, { ceilingLevel: level });
    expect(place(1).building?.ceilingLevel).toBe(1);
    expect(place(2, 39).building?.ceilingLevel).toBe(2);
    expect(place(1, 41).building?.ceilingLevel).toBe(1); // chains off the level-1 tile at 40
    // A chain stays on its own level; an unsupported level is refused.
    expect(place(4).ok).toBe(false);
    expect(place(1).ok).toBe(false);
    // Looking up from the ground hits the nearest free plane above the eye,
    // passing through a plane already tiled there.
    expect(ceilingBuildRayHit(state.buildings, { x: 40.5, y: 1.5, z: 40.5 }, { x: 0, y: 1, z: 0 }, 5)?.level).toBe(2);
    expect(ceilingBuildRayHit(state.buildings, { x: 39.5, y: 1.5, z: 40.5 }, { x: 0, y: 1, z: 0 }, 5)?.level).toBe(3);
    expect(ceilingBuildRayHit(state.buildings, { x: 42.5, y: 1.5, z: 40.5 }, { x: 0, y: 1, z: 0 }, 5)).toBeNull();
    const fresh = setup(); wall(fresh); wall(fresh); wall(fresh);
    expect(ceilingBuildRayHit(fresh.buildings, { x: 40.5, y: 1.5, z: 40.5 }, { x: 0, y: 1, z: 0 }, 5)?.level).toBe(2);
    // Looking down at the floor picks the level below the eye.
    const point = firstPersonBuildPoint({ x: 40.5, y: 41.5 }, 0, -60, 5, fresh.buildings, fresh.buildings);
    expect(point.ceilingLevel).toBe(1);
    const controller = new BuildModeController(fresh, { onValidity: vi.fn(), onPlaced: vi.fn(), onUndo: vi.fn(), onUndoAvailable: vi.fn(), onBuildingLongPress: vi.fn(), onDeleteTarget: vi.fn() });
    controller.startPlacing('wood-ceiling');
    controller.moveGhostToWorld(40.5 * 16, 40.5 * 16, true, 2);
    expect(controller.getPresentationState()).toMatchObject({ ceilingLevel: 2, valid: true });
    expect(controller.confirm(false)).toBe(true); // Set start
    expect(controller.confirm(false)).toBe(true);
    expect(fresh.buildings.at(-1)).toMatchObject({ definitionId: 'wood-ceiling', ceilingLevel: 2 });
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

  it('queues the pillar blueprints for existing characters by level', () => {
    for (const [level, expected] of [[3, ['wood-pillar']], [16, ['wood-pillar', 'stone-pillar']]] as const) {
      const state = setup(); state.player.level = level;
      state.unlockedItemIds = state.unlockedItemIds.filter(id => !id.endsWith('-pillar'));
      const envelope = { meta: { saveVersion: 160, worldGenVersion: 13, contentVersion: 126, appVersion: 'test', savedAt: 1 }, state };
      const loaded = migrateToCurrent(JSON.parse(JSON.stringify(envelope))).save;
      expect(loaded.state.pendingBlueprintGrantIds.filter(id => id.endsWith('-pillar'))).toEqual(expected);
    }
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

describe('walls on ceiling edges', () => {
  /** One wall at the west edge of 40,40 holds a ceiling strip 40..42; stand on it at 41,40. */
  function upstairs() {
    const state = setup(); wall(state);
    for (const x of [40, 41, 42]) { state.player.x = (x + .5) * 16; expect(ceiling(state, x).ok).toBe(true); }
    state.player.x = 41.5 * 16; state.player.y = 40.5 * 16;
    return state;
  }
  const raised = (state: ReturnType<typeof setup>, x: number, edge: 'east' | 'north') =>
    placeBuilding(state, state.buildings, buildableById('wood-wall'), x, 40, { boundaryEdge: edge });

  it('stands a wall on a ceiling edge with nothing under it when built from on top', () => {
    const state = upstairs();
    state.player.elevation = 1100;
    const outer = raised(state, 42, 'east').building!;
    expect(outer.wallLevel).toBe(1);
    const inner = raised(state, 41, 'north').building!;
    expect(inner.wallLevel).toBe(1);
    expect(raised(state, 42, 'east').building!.wallLevel).toBe(2);
  });

  it('keeps building on the ground under the overhang when standing on the ground', () => {
    const state = upstairs();
    state.player.elevation = 1100;
    raised(state, 42, 'east');
    state.player.elevation = 0;
    const under = raised(state, 42, 'east').building!;
    expect(under.wallLevel).toBe(0);
    // The ceiling holds the upper wall, so losing the lower one leaves it in place.
    expect(removeBuilding(state, under.id).ok).toBe(true);
    expect(state.buildings.find((b) => b.definitionId === 'wood-wall' && b.boundaryEdge === 'east')?.wallLevel).toBe(1);
  });

  it('protects walls standing on a ceiling, and drops them as salvage when combat brings the ceiling down', () => {
    const state = upstairs();
    state.player.elevation = 1100;
    const top = raised(state, 42, 'east').building!;
    const tile = state.buildings.find((b) => b.tileX === 42 && buildableById(b.definitionId).layer === 'ceiling')!;
    expect(removeBuilding(state, tile.id)).toMatchObject({ ok: false, message: 'Remove the walls on this ceiling first' });
    const support = state.buildings.find((b) => b.definitionId === 'wood-wall' && b.boundaryEdge === 'west')!;
    expect(damageStructure(state, support.id, 1_000_000).destroyed).toBe(true);
    expect(state.buildings.some((b) => b.id === tile.id)).toBe(false);
    expect(state.buildings.some((b) => b.id === top.id)).toBe(false);
  });
});
