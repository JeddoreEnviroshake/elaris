// @vitest-environment node
import { expect, it } from 'vitest';
import { SpellStatusMarkers } from '../../src/three/spellStatusMarkers';

it('sleeps between spells and clears unused rings and icons before reuse', () => {
  const pool = new SpellStatusMarkers();
  const root = pool.root;
  const body = { x: 3, z: 5, top: 2, statuses: ['burn', 'stun', 'root'] } as const;
  const visible = () => root.children.filter(child => child.visible);
  expect(root.visible).toBe(false);
  pool.update([body, body], 0, false);
  expect(root.visible).toBe(true);
  expect(visible()).toHaveLength(8);
  pool.update([{ ...body, statuses: ['chill'] }], 10, true);
  expect(visible()).toHaveLength(2);
  pool.update([{ ...body, statuses: ['shove'] }], 20, false);
  expect(root.visible).toBe(false);
  expect(visible()).toHaveLength(0);
  pool.update([], 30, false);
  pool.update([{ ...body, x: 24 }], 40, false);
  root.updateMatrixWorld();
  expect(visible()).toHaveLength(4);
  expect(visible().map(child => child.matrixWorld.elements[12])).toEqual([24, 24, 24, 24]);
  pool.dispose();
});
