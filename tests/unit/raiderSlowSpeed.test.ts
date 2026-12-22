import { describe, expect, it } from 'vitest';
import { raiderStepPx } from '../../src/simulation/raids';

const walked = (ticks: number, definition: Parameters<typeof raiderStepPx>[1]): number => {
  let total = 0;
  for (let tick = 0; tick < ticks; tick += 1) total += raiderStepPx(tick, definition);
  return total;
};

describe('Hollow speeds below 1 px/tick', () => {
  it('keeps the whole-pixel speed when no tenths are set', () => {
    expect(walked(60, { speedPxPerTick: 2 })).toBe(120);
    expect(raiderStepPx(7, { speedPxPerTick: 1 })).toBe(1);
  });

  it('spreads a fractional speed over ticks in whole-pixel steps', () => {
    const half = { speedPxPerTick: 1, speedTenthsPerTick: 5 };
    expect(walked(60, half)).toBe(30);
    expect(walked(100, { speedPxPerTick: 1, speedTenthsPerTick: 1 })).toBe(10);
    for (let tick = 0; tick < 40; tick += 1) expect([0, 1]).toContain(raiderStepPx(tick, half));
  });

  it('lets tenths override the whole-pixel speed in either direction', () => {
    expect(walked(10, { speedPxPerTick: 1, speedTenthsPerTick: 25 })).toBe(25);
  });
});
