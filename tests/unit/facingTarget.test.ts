import { describe, expect, it } from 'vitest';
import { pickFacingTarget, type CrosshairCandidate } from '../../src/presentation/crosshairTarget';

const T = 16;
const at = (id: string, tx: number, ty: number, reachTiles = 10): CrosshairCandidate =>
  ({ kind: 'creature', id, x: tx * T, y: ty * T, label: id, reachPx: reachTiles * T });
const origin = { x: 0, y: 0 };
const east = { x: 1, y: 0 };

describe('pickFacingTarget (third person)', () => {
  it('picks the candidate most in line with the facing over a nearer one off to the side', () => {
    const ahead = at('ahead', 4, 0);
    const side = at('side', 2, 2); // 45° off, nearer
    expect(pickFacingTarget(origin, east, [side, ahead], T)?.id).toBe('ahead');
  });

  it('lets a near thing just off-line beat a far one dead ahead', () => {
    const near = at('near', 2, 0.3);
    const far = at('far', 9, 0);
    expect(pickFacingTarget(origin, east, [far, near], T)?.id).toBe('near');
  });

  it('ignores things behind, outside the cone, or out of reach', () => {
    expect(pickFacingTarget(origin, east, [at('behind', -3, 0), at('wide', 0, 3), at('far', 5, 0, 2)], T)).toBeNull();
  });

  it('counts a candidate underfoot as in front', () => {
    expect(pickFacingTarget(origin, east, [at('under', 0.1, 0)], T)?.id).toBe('under');
  });

  it('accepts an unnormalised facing and rejects a zero one', () => {
    expect(pickFacingTarget(origin, { x: 0, y: -5 }, [at('north', 0, -3)], T)?.id).toBe('north');
    expect(pickFacingTarget(origin, { x: 0, y: 0 }, [at('north', 0, -3)], T)).toBeNull();
  });
});
