import { expect, it } from 'vitest';
import * as THREE from 'three';
import { streetCoals } from '../../src/three/townEntrance';

it('fits the recessed hearth in one indexed mesh with a hot core and dark crust', () => {
  const { geometry, material } = streetCoals();
  expect(material.vertexColors).toBe(true);
  expect(geometry.groups).toHaveLength(0);
  expect(Object.keys(geometry.attributes).sort()).toEqual(['color', 'position']);
  const index = geometry.index!, points = geometry.getAttribute('position'), paint = geometry.getAttribute('color');
  expect(paint.count).toBe(points.count);
  expect(index.count / 3).toBeLessThan(680);
  expect(index.array.byteLength + points.array.byteLength + paint.array.byteLength).toBeLessThan(14_000);
  expect(Math.max(...index.array)).toBe(points.count - 1);
  geometry.computeBoundingBox();
  // Relative to the opening in assets-src/blender/weaponsmith.py.
  const mouth = new THREE.Box3(new THREE.Vector3(-.47, 0, -.25), new THREE.Vector3(.47, .3, .23));
  expect(mouth.containsBox(geometry.boundingBox!)).toBe(true);
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  let smallest = Infinity;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(points, index.getX(i));
    b.fromBufferAttribute(points, index.getX(i+1));
    c.fromBufferAttribute(points, index.getX(i+2));
    smallest = Math.min(smallest, b.sub(a).cross(c.sub(a)).lengthSq());
  }
  expect(smallest).toBeGreaterThan(1e-12);
  const reds = Array.from({ length: points.count }, (_, i) => paint.getX(i));
  expect(Math.max(...reds)).toBeGreaterThan(1);
  expect(Math.min(...reds)).toBeLessThan(.12);
  material.dispose();
  geometry.dispose();
});
