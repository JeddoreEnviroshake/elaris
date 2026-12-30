import { describe, expect, it } from 'vitest';
import { buildableById } from '../../src/content/buildingParts';
import { createInitialState } from '../../src/simulation/state';
import { placeBuilding, validatePlacement } from '../../src/simulation/gameplayCommands';
import { strandedStairs } from '../../src/simulation/verticalMovement';

function room(floor: 'thatch-floor' | 'wood-floor' | 'stone-floor' | 'metal-floor' = 'wood-floor', roofed = false) {
  const state = createInitialState(1234);
  state.player.x = 42 * 16; state.player.y = 41 * 16;
  state.resourceNodes = [];
  state.inventory.wood = 200; state.inventory.stone = 100; state.inventory.fiber = 100; state.inventory['iron-ingot'] = 100;
  state.unlockedItemIds.push(floor, 'wood-stairs', 'wood-wall', 'wood-ceiling');
  for (let y = 40; y < 44; y++) {
    expect(placeBuilding(state, state.buildings, buildableById(floor), 40, y).ok).toBe(true);
    if (!roofed) continue;
    for (let block = 0; block < 2; block++) {
      expect(placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, y, { boundaryEdge: 'west' }).ok).toBe(true);
    }
  }
  if (roofed) for (let y = 40; y < 44; y++) {
    expect(placeBuilding(state, state.buildings, buildableById('wood-ceiling'), 40, y).ok).toBe(true);
  }
  return state;
}

describe('stairs on floors', () => {
  it('builds stairs over a run of floor tiles', () => {
    for (const floor of ['thatch-floor', 'wood-floor', 'stone-floor', 'metal-floor'] as const) {
      const state = room(floor);
      const check = validatePlacement(state, state.buildings, buildableById('wood-stairs'), 40, 40);
      expect(check.message).toBe('');
      expect(check.ok).toBe(true);
    }
  });

  it('builds stairs on the floor of a roofed room from inside it', () => {
    const state = room('wood-floor', true);
    const placed = placeBuilding(state, state.buildings, buildableById('wood-stairs'), 40, 40);
    expect(placed.ok).toBe(true);
    expect(placed.building?.stairLevel).toBeUndefined();
  });

  it('still builds roof stairs when standing on that roof', () => {
    const state = room('wood-floor', true);
    state.player.elevation = 2200;
    const placed = placeBuilding(state, state.buildings, buildableById('wood-stairs'), 40, 40);
    expect(placed.ok).toBe(true);
    expect(placed.building?.stairLevel).toBe(2);
  });

  it('lets roof stairs on a small room overhang its edge, foot on the roof', () => {
    // A 3-tile roof cannot hold a 4-tile staircase; its foot can.
    const state = createInitialState(1234);
    state.resourceNodes = [];
    state.inventory.wood = 500;
    state.unlockedItemIds.push('wood-stairs', 'wood-wall', 'wood-ceiling');
    state.player.x = 42 * 16; state.player.y = 41 * 16;
    for (let y = 40; y < 43; y++) for (let block = 0; block < 2; block++) {
      expect(placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, y, { boundaryEdge: 'west' }).ok).toBe(true);
    }
    for (let y = 40; y < 43; y++) expect(placeBuilding(state, state.buildings, buildableById('wood-ceiling'), 40, y).ok).toBe(true);
    state.player.x = 40 * 16 + 8; state.player.y = 40 * 16 + 4;
    state.player.elevation = 2200;
    const placed = placeBuilding(state, state.buildings, buildableById('wood-stairs'), 40, 40);
    expect(placed.message).not.toContain('Stairs need');
    expect(placed.ok).toBe(true);
    expect(placed.building?.stairLevel).toBe(2);
    expect(placed.building?.stairFacing).toBe('south');
    expect(strandedStairs(state.buildings)).toEqual([]);
    // From the ground the same overhang is uneven footing.
    const ground = createInitialState(1234);
    Object.assign(ground, { buildings: state.buildings.filter((b) => b.definitionId !== 'wood-stairs'), resourceNodes: [] });
    ground.inventory.wood = 50; ground.unlockedItemIds.push('wood-stairs');
    ground.player.x = 40 * 16 + 8; ground.player.y = 38 * 16;
    expect(validatePlacement(ground, ground.buildings, buildableById('wood-stairs'), 40, 40).ok).toBe(false);
    // Losing the ceiling under the foot brings them down.
    const footCeiling = state.buildings.findIndex((b) => b.definitionId === 'wood-ceiling' && b.tileX === 40 && b.tileY === 40);
    state.buildings.splice(footCeiling, 1);
    expect(strandedStairs(state.buildings).map((b) => b.id)).toEqual([placed.building!.id]);
  });

  it('stands stairs on the roof under your feet, not a higher one above it', () => {
    const state = room('wood-floor', true);
    state.buildings = state.buildings.filter((b) => b.definitionId !== 'wood-floor');
    // A second storey: walls on the first roof, then its own ceiling.
    for (let y = 40; y < 44; y++) for (let block = 0; block < 2; block++) {
      expect(placeBuilding(state, state.buildings, buildableById('wood-wall'), 40, y, { boundaryEdge: 'west' }).ok).toBe(true);
    }
    for (let y = 40; y < 44; y++) {
      const ceiling = placeBuilding(state, state.buildings, buildableById('wood-ceiling'), 40, y);
      expect(ceiling.building?.ceilingLevel).toBe(4);
    }
    state.player.elevation = 2200;
    const placed = placeBuilding(state, state.buildings, buildableById('wood-stairs'), 40, 40);
    expect(placed.ok).toBe(true);
    expect(placed.building?.stairLevel).toBe(2);
  });
});
