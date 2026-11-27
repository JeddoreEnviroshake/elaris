import { describe, expect, it } from 'vitest';
import type { BuildingState } from '../../src/simulation/state';
import { pickBuildingAlongRay } from '../../src/presentation/buildRayPick';
import { firstPersonBuildPoint, firstPersonEyeRay } from '../../src/three/firstPersonView';
import { BuildModeController } from '../../src/scenes/buildMode';
import { createInitialState } from '../../src/simulation/state';

const part = (id: string, definitionId: string, tileX: number, tileY: number, extra: Partial<BuildingState> = {}): BuildingState =>
  ({ id, definitionId, tileX, tileY, ...extra } as BuildingState);

describe('crosshair part picking', () => {
  // Player stands at tile (20.5, 22.5) looking north (yaw 0).
  const player = { x: 20.5, y: 22.5 };
  const wall = part('wall', 'wood-wall', 20, 20, { boundaryEdge: 'south' });
  const ceiling = part('ceiling', 'wood-ceiling', 20, 22, { ceilingLevel: 2 });
  const floor = part('floor', 'wood-floor', 20, 21);

  it('picks the wall the crosshair is on, not the ceiling over the player', () => {
    const ray = firstPersonEyeRay(player, 0, -20);
    expect(pickBuildingAlongRay([wall, ceiling, floor], ray.origin, ray.direction, 7)?.id).toBe('wall');
  });

  it('picks the ceiling when looking up at it and the floor when looking down', () => {
    const up = firstPersonEyeRay(player, 0, 60);
    expect(pickBuildingAlongRay([wall, ceiling, floor], up.origin, up.direction, 7)?.id).toBe('ceiling');
    const down = firstPersonEyeRay(player, 0, -55);
    expect(pickBuildingAlongRay([wall, ceiling, floor], down.origin, down.direction, 7)?.id).toBe('floor');
  });

  it('never picks a part hidden behind the ground', () => {
    const down = firstPersonEyeRay(player, 0, -70);
    expect(pickBuildingAlongRay([part('far', 'wood-floor', 20, 15)], down.origin, down.direction, 7)).toBeNull();
  });
});

describe('ceiling placement aim', () => {
  it('aims at the ground the crosshair touches, not a one-block wall-top plane in front of it', () => {
    const walls = [part('w', 'wood-wall', 20, 20, { boundaryEdge: 'west' })];
    // Looking down at the ground ~2.6 tiles ahead, beside a one-block wall.
    const point = firstPersonBuildPoint({ x: 20.5, y: 23 }, 0, -30, 5, walls, walls);
    expect(point.y).toBeCloseTo(23 - 1.5 / Math.tan(Math.PI / 6), 3);
  });
});

describe('upgrade selection colour', () => {
  it('reads green only when the upgrade can be paid for', () => {
    const state = createInitialState(1234);
    state.player.x = 20 * 16; state.player.y = 21 * 16;
    state.unlockedItemIds.push('stone-wall');
    state.buildings.push(part('wall', 'wood-wall', 20, 20, { boundaryEdge: 'south' }));
    const controller = new BuildModeController(state, {
      onValidityChange: () => {}, onDeleteTarget: () => {}, onUndoAvailable: () => {}, onBuildingLongPress: () => {},
    } as never);
    controller.startDeleting('upgrade');
    controller.aimDeleteAtBuilding(state.buildings[0]!);
    state.inventory.stone = 0;
    expect(controller.getSelectionPresentationState()?.valid).toBe(false);
    state.inventory.stone = 999;
    expect(controller.getSelectionPresentationState()?.valid).toBe(true);
  });
});
