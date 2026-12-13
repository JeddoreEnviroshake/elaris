import { describe, expect, it } from 'vitest';
import { mistEdgeFade, poisonMistLayout, POISON_MIST_WISPS, wrapMist } from '../../src/three/poisonMist';

describe('poison mist wisps', () => {
  it('keeps a small fixed field spread around the player', () => {
    const layout = poisonMistLayout();
    expect(layout).toHaveLength(POISON_MIST_WISPS);
    for (const wisp of layout) {
      expect(Math.abs(wisp.x)).toBeLessThanOrEqual(13);
      expect(Math.abs(wisp.z)).toBeLessThanOrEqual(13);
      expect(wisp.y).toBeGreaterThan(0.4);
    }
  });

  it('wraps offsets so the field follows the player forever', () => {
    expect(wrapMist(0)).toBe(0);
    expect(wrapMist(14)).toBeCloseTo(-12);
    expect(wrapMist(-14)).toBeCloseTo(12);
    expect(wrapMist(26 * 50 + 3)).toBeCloseTo(3);
  });

  it('shrinks wisps to nothing at the wrap seam', () => {
    expect(mistEdgeFade(0, 0)).toBe(1);
    expect(mistEdgeFade(12.9, 0)).toBeLessThan(0.05);
    expect(mistEdgeFade(0, -13)).toBe(0);
  });
});
