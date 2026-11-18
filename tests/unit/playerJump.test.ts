import { describe, expect, it } from 'vitest';
import { JUMP_DURATION_MS, PlayerJump, jumpHeightAt } from '../../src/presentation/playerJump';

describe('main-world jump', () => {
  it('rises to about 0.84 blocks and lands after the full arc', () => {
    expect(jumpHeightAt(0)).toBe(0);
    expect(jumpHeightAt(JUMP_DURATION_MS / 2)).toBeCloseTo(0.84, 2);
    expect(jumpHeightAt(JUMP_DURATION_MS)).toBe(0);
    expect(jumpHeightAt(-10)).toBe(0);
  });

  it('starts only when allowed and ignores presses while airborne except a short buffer', () => {
    const jump = new PlayerJump();
    expect(jump.request(1000, false)).toBe(false);
    expect(jump.height(1000, true)).toBe(0);
    expect(jump.request(1000, true)).toBe(true);
    expect(jump.height(1200, true)).toBeGreaterThan(0.5);
    // Too early: forgotten by landing.
    expect(jump.request(1100, true)).toBe(false);
    expect(jump.height(1000 + JUMP_DURATION_MS + 1, true)).toBe(0);
  });

  it('chains a press made just before landing', () => {
    const jump = new PlayerJump();
    jump.request(0, true);
    jump.request(JUMP_DURATION_MS - 60, true);
    expect(jump.height(JUMP_DURATION_MS + 100, true)).toBeGreaterThan(0);
  });

  it('drops to the ground at once when jumping stops being allowed', () => {
    const jump = new PlayerJump();
    jump.request(0, true);
    expect(jump.height(200, false)).toBe(0);
    expect(jump.height(220, true)).toBe(0);
  });
});
