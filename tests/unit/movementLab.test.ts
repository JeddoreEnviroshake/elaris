import { describe, expect, it } from 'vitest';
import { createLabBody, requestLabJump, stepLabBody, toggleLabLevitation, type LabBody } from '../../src/simulation/movementLab';

function walk(body: LabBody, x: number, z: number, seconds: number): void {
  for (let t = 0; t < Math.round(seconds * 120); t++) stepLabBody(body, x, z, 1 / 120);
}
function onBridge(): LabBody {
  return { ...createLabBody(), x: 12, z: 9.5, y: 3, surface: 'bridge-start' };
}
describe('movement courtyard real elevation', () => {
  it('climbs the complete stair without jumping and blocks the terrace side', () => {
    const body = createLabBody(); walk(body, 0, -1, 2.1);
    expect(body.y).toBe(3); expect(body.surface).toBe('terrace'); expect(body.jumps).toBe(0);
    const side = { ...createLabBody(), x: 1, z: 9.5 };
    walk(side, 1, 0, 2); expect(side.x).toBeLessThan(3); expect(side.y).toBe(0);
  });
  it('crosses the broken walkway with a timed jump and safely falls without one', () => {
    const jump = onBridge(); requestLabJump(jump); walk(jump, 1, 0, .75);
    expect(jump.surface).toBe('bridge-end'); expect(jump.y).toBe(3); expect(jump.jumps).toBe(1);
    const fall = onBridge(); walk(fall, 1, 0, .75);
    expect(fall.y).toBeLessThan(1);
    walk(fall, 0, 0, .5); expect(fall.y).toBe(0); expect(fall.surface).toBe('ground'); expect(fall.grounded).toBe(true);
  });
  it('walks beneath the same bridge and stops a jump at its underside', () => {
    const body = { ...createLabBody(), x: 11.5, z: 13 };
    walk(body, 0, -1, .8); expect(body.z).toBeLessThan(10); expect(body.y).toBe(0);
    requestLabJump(body);
    let peak = 0;
    for (let i = 0; i < 120; i++) { stepLabBody(body, 0, 0, 1 / 120); peak = Math.max(peak, body.y); }
    expect(peak).toBeLessThanOrEqual(.851); expect(body.y).toBe(0);
    toggleLabLevitation(body); walk(body, 0, 0, 2);
    expect(body.y).toBeLessThanOrEqual(.851);
  });
  it('cannot double jump or climb the tall ledge by normal jumping', () => {
    const body = { ...onBridge(), x: 19.3, surface: 'bridge-end' };
    requestLabJump(body); walk(body, 1, 0, .2); requestLabJump(body); walk(body, 1, 0, .4);
    expect(body.jumps).toBe(1); expect(body.x).toBeLessThan(21); expect(body.y).toBeLessThan(4);
  });
  it('levitates from the walkway, reaches the tall ledge and lands on top', () => {
    const body = { ...onBridge(), x: 19, surface: 'bridge-end' };
    toggleLabLevitation(body); walk(body, 0, 0, .8); walk(body, 1, 0, .8);
    expect(body.x).toBeGreaterThan(22); expect(body.y).toBeCloseTo(4.8, 1);
    toggleLabLevitation(body); walk(body, 0, 0, .5);
    expect(body.y).toBe(4.5); expect(body.surface).toBe('levitation-ledge'); expect(body.grounded).toBe(true);
  });
  it('uses coyote time just after walking off and normalizes diagonal speed', () => {
    const body = { ...onBridge(), x: 13.2, grounded: false, coyote: .08 };
    requestLabJump(body); walk(body, 1, 0, .05); expect(body.vy).toBeGreaterThan(0);
    const diagonal = createLabBody(), straight = createLabBody();
    walk(diagonal, 1, 1, .2); walk(straight, 1, 0, .2);
    expect(Math.hypot(diagonal.x - 5.5, diagonal.z - 20)).toBeCloseTo(straight.x - 5.5, 5);
  });
});
