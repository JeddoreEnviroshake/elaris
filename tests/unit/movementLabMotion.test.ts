import { describe, expect, it } from 'vitest';
import { createLabBody, requestLabJump, stepLabBody } from '../../src/simulation/movementLab';
import { LabStepSmoother } from '../../src/three/movementLabMotion';

describe('courtyard stair presentation', () => {
  it('turns the ten stair snaps into a continuous climb and settles on the terrace', () => {
    const body = createLabBody(), motion = new LabStepSmoother();
    let viewY = 0, largestRise = 0, largestPhysicsRise = 0;
    for (let i = 0; i < 360; i++) {
      const previousY = body.y, grounded = body.grounded;
      stepLabBody(body, 0, i < 252 ? -1 : 0, 1 / 120);
      const nextView = motion.update(previousY, body.y, grounded, body.grounded, 1 / 120);
      largestRise = Math.max(largestRise, nextView - viewY);
      largestPhysicsRise = Math.max(largestPhysicsRise, body.y - previousY);
      expect(nextView).toBeGreaterThanOrEqual(viewY - .00001);
      expect(nextView).toBeLessThanOrEqual(body.y + .00001);
      viewY = nextView;
    }
    expect(largestPhysicsRise).toBeCloseTo(.3);
    expect(largestRise).toBeLessThan(.04);
    expect(viewY).toBeCloseTo(3, 4);
    expect(body.surface).toBe('terrace');
  });

  it('presents a jump immediately and never eases an ordinary fall or landing', () => {
    const body = createLabBody(), motion = new LabStepSmoother();
    requestLabJump(body);
    for (let i = 0; i < 100; i++) {
      const previousY = body.y, grounded = body.grounded;
      stepLabBody(body, 0, 0, 1 / 120);
      expect(motion.update(previousY, body.y, grounded, body.grounded, 1 / 120)).toBeCloseTo(body.y, 8);
    }
    expect(body.grounded).toBe(true);
  });

  it('keeps a stair-to-jump transition continuous and clears offsets on reset', () => {
    const motion = new LabStepSmoother();
    const stairY = motion.update(0, .3, true, true, 1 / 120);
    const jumpY = motion.update(.3, .345, true, false, 1 / 120);
    expect(jumpY - stairY).toBeGreaterThan(.045);
    expect(jumpY - stairY).toBeLessThan(.07);
    motion.reset();
    expect(motion.update(0, 0, true, true, 1 / 120)).toBe(0);
  });
});
