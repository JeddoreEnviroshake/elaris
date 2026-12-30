import { describe, expect, it } from 'vitest';
import { interpolateRenderPoint, movementRenderPoint } from '../../src/scenes/renderMotion';
import { createGridMovementState, resetGridMovement, stepMovement } from '../../src/simulation/commands';
import { createInitialState } from '../../src/simulation/state';
import { FIXED_STEP_MS, TILE_SIZE } from '../../src/config/platform';

describe('interpolateRenderPoint', () => {
  it('renders between consecutive fixed-step positions', () => {
    expect(interpolateRenderPoint({ x: 10, y: 20 }, { x: 14, y: 12 }, 0.25)).toEqual({
      x: 11,
      y: 18,
    });
  });

  it('clamps alpha so a render frame cannot overshoot the simulation', () => {
    expect(interpolateRenderPoint({ x: 2, y: 3 }, { x: 8, y: 9 }, -1)).toEqual({ x: 2, y: 3 });
    expect(interpolateRenderPoint({ x: 2, y: 3 }, { x: 8, y: 9 }, 2)).toEqual({ x: 8, y: 9 });
  });

});

describe('subpixel movement presentation', () => {
  it.each([[1, 1], [-1, -1], [0.9, -0.3], [-0.3, 0.9]])(
    'keeps each rendered step uniform along direction (%s, %s)', (x, y) => {
      const state = createInitialState(1234);
      state.player.x = 40 * TILE_SIZE;
      state.player.y = 40 * TILE_SIZE;
      const movement = createGridMovementState();
      const frames: { x: number; y: number }[] = [];
      let previous = movementRenderPoint(state.player, movement);
      for (let tick = 0; tick < 12; tick += 1) {
        stepMovement(state, { x, y, continuous: true, slow: false }, FIXED_STEP_MS, movement);
        const current = movementRenderPoint(state.player, movement);
        for (const alpha of [0, 0.5]) frames.push(interpolateRenderPoint(previous, current, alpha));
        previous = current;
        expect(Number.isInteger(state.player.x)).toBe(true);
        expect(Number.isInteger(state.player.y)).toBe(true);
      }
      const dx = frames[1]!.x - frames[0]!.x;
      const dy = frames[1]!.y - frames[0]!.y;
      for (let i = 2; i < frames.length; i += 1) {
        expect(frames[i]!.x - frames[i - 1]!.x).toBeCloseTo(dx, 8);
        expect(frames[i]!.y - frames[i - 1]!.y).toBeCloseTo(dy, 8);
      }
    },
  );

  it('uses the exact saved position after movement is reset for a teleport', () => {
    const movement = createGridMovementState();
    movement.subX = 750;
    movement.subY = -300;
    resetGridMovement(movement);
    expect(movementRenderPoint({ x: 120, y: 240 }, movement)).toEqual({ x: 120, y: 240 });
  });
});
