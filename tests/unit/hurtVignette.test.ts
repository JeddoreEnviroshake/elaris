import { describe, expect, it, vi } from 'vitest';
import { HurtVignette } from '../../src/ui/hurtVignette';

describe('hurt vignette', () => {
  it('pulses on a real hit, never on the first frame, drains, healing or defeat', () => {
    const vignette = new HurtVignette();
    const pulse = vi.spyOn(vignette, 'pulse').mockImplementation(() => {});
    vignette.observe(100, 100, false);
    vignette.observe(99, 100, false); // a drain
    vignette.observe(100, 100, false); // healing
    vignette.observe(0, 100, true); // defeat has its own screen
    expect(pulse).not.toHaveBeenCalled();
    vignette.observe(100, 100, false);
    vignette.observe(94, 100, false);
    expect(pulse).toHaveBeenCalledTimes(1);
    expect(pulse.mock.calls[0]![0]).toBeGreaterThan(0);
    expect(pulse.mock.calls[0]![0]).toBeLessThanOrEqual(1);
  });
});
