import { expect, it } from 'vitest';
import { TILE_SIZE } from '../../src/config/platform';
import { createFrostmerePlaytest, nearbyBell } from '../../src/simulation/frostmerePlaytest';
import { createGridMovementState, requestJump, stepMovement } from '../../src/simulation/commands';
import { castSelectedMagic } from '../../src/simulation/magicAbilities';
import { advanceMagic } from '../../src/simulation/magicStatus';

function run(start: string) {
  const state = createFrostmerePlaytest(start), movement = createGridMovementState();
  function move(y: number, count: number) {
    for (let i = 0; i < count; i++) {
      state.tick++;
      advanceMagic(state);
      stepMovement(state, { x: 0, y, slow: false, continuous: true }, 1000 / 60, movement);
    }
  }
  function walk(target: number) {
    const dir = Math.sign(target - state.player.y / TILE_SIZE);
    for (let i = 0; i < 800 && (target * TILE_SIZE - state.player.y) * dir > 1; i++) move(dir, 1);
    expect(Math.abs(state.player.y - target * TILE_SIZE)).toBeLessThanOrEqual(2);
  }
  const cast = () => expect(castSelectedMagic(state, { x: 0, y: -1 }).ok).toBe(true);
  return { state, movement, walk, cast, move };
}

it('walks to the pier, floats across, lands at the bell and walks back without mana', () => {
  const { state, walk, cast, move } = run('approach');
  walk(101);
  expect(state.player.elevation).toBe(1000);
  cast();
  walk(84);
  expect(nearbyBell(state)).toBeNull();
  cast();
  move(0, 30);
  expect(nearbyBell(state)?.id).toBe('bell');
  state.currentArea.previewBridge = true;
  state.player.mana = 0;
  expect(nearbyBell(state)).toBeNull();
  walk(123);
  expect(state.player.elevation ?? 0).toBe(0);
});
it('recovers after running out of mana over deep water, even without previous footing', () => {
  const { state, move, walk, cast, movement } = run('bridge');
  move(0, 3);
  cast();
  walk(97);
  movement.lastSafe = null;
  state.player.mana = 0;
  move(0, 100);
  expect(state.player.y / TILE_SIZE).toBe(101);
  expect(state.player.elevation).toBe(1000);
});

it('keeps the western viewpoint accessible without magic and the preview bounded', () => {
  const { state, walk, move } = run('approach');
  state.player.x = 34 * TILE_SIZE;
  walk(74);
  expect(state.player.elevation).toBe(8000);
  walk(121);
  expect(state.player.elevation ?? 0).toBe(0);
  const key = state.currentArea.key;
  move(1, 700);
  expect(state.currentArea.key).toBe(key);
});

it('returns a missed jump and a cancelled cast to the pier', () => {
  const { state, movement, move, cast, walk } = run('bridge');
  move(0, 3);
  requestJump(movement);
  move(-1, 35);
  move(0, 70);
  expect(state.player.y / TILE_SIZE).toBeGreaterThanOrEqual(100);
  expect(state.player.elevation).toBe(1000);
  cast();
  walk(96);
  move(0, 30);
  cast();
  move(0, 90);
  expect(state.player.y / TILE_SIZE).toBeGreaterThanOrEqual(100);
  expect(state.player.elevation).toBe(1000);
});
