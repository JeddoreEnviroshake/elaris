import { describe, expect, it, vi } from 'vitest';
import { BuildModeController } from '../../src/scenes/buildMode';
import { createInitialState } from '../../src/simulation/state';

describe('3D placement controller without a 2D scene', () => {
  it('defaults to wall areas and previews every row before committing and refunding the group', () => {
    const state = createInitialState(1234);
    state.player.x = 40 * 16; state.player.y = 41 * 16;
    state.resourceNodes = [];
    state.inventory.wood = 100;
    state.unlockedItemIds.push('wood-wall');
    const callbacks = {onValidity:vi.fn(),onPlaced:vi.fn(),onUndo:vi.fn(),onUndoAvailable:vi.fn(),onBuildingLongPress:vi.fn(),onDeleteTarget:vi.fn()};
    const controller = new BuildModeController(state, callbacks);
    controller.startPlacing('wood-wall');
    controller.moveGhostToWorld(40.5 * 16, 40 * 16);
    controller.confirm(false);
    controller.moveGhostToWorld(42.5 * 16, 40 * 16);
    controller.setWallDragHeight(3);
    expect(controller.getBatchPresentationStates().map(part => part.wallLevel)).toEqual([0,0,0,1,1,1,2,2,2]);
    expect(controller.confirm(false)).toBe(true);
    expect(state.buildings).toHaveLength(9);
    expect(state.inventory.wood).toBe(91);
    expect(controller.undoLastPlacement()).toBe(true);
    expect(state.buildings).toHaveLength(0);
    expect(state.inventory.wood).toBe(100);
    controller.confirm(false);
    controller.setWallDragHeight(65);
    expect(controller.confirm(false)).toBe(false);
    expect(state.buildings).toHaveLength(0);
    expect(state.inventory.wood).toBe(100);
  });
  it('fills a ceiling rectangle from its supported far corner with matching previews', () => {
    const state = createInitialState(1234);
    state.player.x = 40 * 16; state.player.y = 41 * 16;
    state.resourceNodes = [];
    state.inventory.wood = 100;
    state.unlockedItemIds.push('wood-ceiling');
    state.buildings.push({id:'support',definitionId:'wood-wall',tileX:42,tileY:41,boundaryEdge:'east',wallLevel:0});
    const callbacks = {onValidity:vi.fn(),onPlaced:vi.fn(),onUndo:vi.fn(),onUndoAvailable:vi.fn(),onBuildingLongPress:vi.fn(),onDeleteTarget:vi.fn()};
    const controller = new BuildModeController(state, callbacks);
    controller.startPlacing('wood-ceiling');
    // The far corner (41,40) is three steps from the wall: the most a ceiling may span.
    controller.moveGhostToWorld(41.5 * 16, 40.5 * 16);
    controller.confirm(false);
    controller.moveGhostToWorld(42.5 * 16, 41.5 * 16);
    const preview = controller.getBatchPresentationStates();
    expect(preview).toHaveLength(4);
    expect(preview.every(part => part.valid && part.ceilingLevel === 1)).toBe(true);
    expect(controller.confirm(false)).toBe(true);
    expect(state.buildings.slice(1).map(part => [part.tileX,part.tileY,part.ceilingLevel]))
      .toEqual(preview.map(part => [part.tileX,part.tileY,part.ceilingLevel]));
    expect(controller.undoLastPlacement()).toBe(true);
    expect(state.buildings.map(part => part.id)).toEqual(['support']);
  });
  it('preserves a manually rotated wall while first-person aim updates', () => {
    const state = createInitialState(42);
    const callbacks = {onValidity:vi.fn(),onPlaced:vi.fn(),onUndo:vi.fn(),onUndoAvailable:vi.fn(),onBuildingLongPress:vi.fn(),onDeleteTarget:vi.fn()};
    const controller = new BuildModeController(state, callbacks);
    controller.startPlacing('thatch-wall');
    controller.moveGhostToWorld(1280, 1280, true);
    controller.toggleRotation();
    const rotated = controller.getPresentationState()!;
    controller.moveGhostToWorld(1280, 1280, true);
    expect(controller.getPresentationState()).toMatchObject({ rotated: true, boundaryEdge: rotated.boundaryEdge });
  });
  it('keeps a first-person placement at the aimed tile after confirming', () => {
    const state = createInitialState(42);
    state.unlockedItemIds.push('thatch-floor');
    state.inventory.fiber = 20;
    const callbacks = {onValidity:vi.fn(),onPlaced:vi.fn(),onUndo:vi.fn(),onUndoAvailable:vi.fn(),onBuildingLongPress:vi.fn(),onDeleteTarget:vi.fn()};
    const controller = new BuildModeController(state, callbacks);
    controller.startPlacing('thatch-floor');
    const preview = controller.getPresentationState()!;
    expect(controller.confirm(false)).toBe(true); // Set start
    expect(controller.confirm(false)).toBe(true);
    expect(controller.confirm(false)).toBe(true); // Set the next start
    expect(controller.getPresentationState()).toMatchObject({ tileX: preview.tileX, tileY: preview.tileY, valid: false });
    expect(controller.confirm(false)).toBe(false);
    expect(state.buildings).toHaveLength(1);
    controller.startDeleting();
    controller.aimDeleteAtWorld(-100, -100, true);
    expect(controller.deleteTarget).toBeNull();
    expect(callbacks.onDeleteTarget).toHaveBeenLastCalledWith(null);
  });
  it('validates, confirms and refunds a placement using only shared game state', () => {
    const state = createInitialState(42);
    state.unlockedItemIds.push('thatch-floor');
    state.inventory.fiber = 20;
    const callbacks = {onValidity:vi.fn(),onPlaced:vi.fn(),onUndo:vi.fn(),onUndoAvailable:vi.fn(),onBuildingLongPress:vi.fn(),onDeleteTarget:vi.fn()};
    const controller = new BuildModeController(state, callbacks);
    controller.startPlacing('thatch-floor');
    const preview = controller.getPresentationState();
    expect(preview).toMatchObject({definitionId:'thatch-floor',valid:true,layer:'surface'});
    const fiber = state.inventory.fiber;
    expect(controller.confirm()).toBe(true); // Set start
    expect(controller.confirm()).toBe(true);
    expect(state.buildings).toHaveLength(1);
    expect(state.inventory.fiber).toBeLessThan(fiber);
    expect(controller.undoLastPlacement()).toBe(true);
    expect(state.buildings).toHaveLength(0);
    expect(state.inventory.fiber).toBe(fiber);
    expect(controller.undoLastPlacement()).toBe(false);
    controller.cancel();
    expect(controller.getPresentationState()).toBeNull();
  });
});
