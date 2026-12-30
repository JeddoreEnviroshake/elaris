import { expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCraftedFurniture } from '../../src/three/craftedFurniture';
import { CraftGeometry } from '../../src/three/craftGeometry';

const colors = { accent: 0x81b949, glow: 0xffd984 };

// Expand the ordered triangles in room coordinates, independent of index sharing.
function attributes(parent: THREE.Group) {
  const samples = { carved: [] as number[], fittings: [] as number[] };
  let bytes = 0;
  parent.updateMatrixWorld(true);
  parent.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || !/\.(carved|fittings)$/.test(mesh.name)) return;
    const values = mesh.name.endsWith('.carved') ? samples.carved : samples.fittings;
    const geo = mesh.geometry as THREE.BufferGeometry;
    const position = geo.getAttribute('position'), normal = geo.getAttribute('normal');
    const color = geo.getAttribute('color'), uv = geo.getAttribute('uv');
    const matrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    bytes += (geo.index?.array.byteLength ?? 0) + Object.values(geo.attributes).reduce((sum, a) => sum + a.array.byteLength, 0);
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < (geo.index?.count ?? position.count); i++) {
      const v = geo.index?.getX(i) ?? i;
      p.fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld);
      n.fromBufferAttribute(normal, v).applyNormalMatrix(matrix);
      values.push(p.x, p.y, p.z, n.x, n.y, n.z, color.getX(v), color.getY(v), color.getZ(v), uv.getX(v), uv.getY(v));
    }
  });
  return { samples, bytes };
}

it('preserves rotated furniture, pigments and normals and keeps the fire on a separate transform', () => {
  const room = (batch?: CraftGeometry) => {
    const group = new THREE.Group();
    for (const [i, prefab] of (['counter', 'forge', 'crate', 'barrel'] as const).entries()) {
      const root = new THREE.Group();
      root.position.set(1.73 + i, .03, 3.45);
      root.rotation.y = Math.PI * (i - 1) / 4;
      root.scale.set(.82, 1, .82);
      const animations = buildCraftedFurniture(root, prefab, colors, true, batch);
      if (prefab === 'forge') {
        expect(animations.length).toBeGreaterThan(0);
        expect(animations.every(m => m.object.parent === root)).toBe(true);
      }
      if (root.children.length) group.add(root);
    }
    if (batch) expect(batch.finish(group, 'room-furniture')).toHaveLength(2);
    return attributes(group);
  };
  const original = room(), merged = room(new CraftGeometry());
  for (const key of ['carved', 'fittings'] as const) {
    const expected = original.samples[key], actual = merged.samples[key];
    expect(actual.length).toBe(expected.length);
    expect(actual.reduce((max, value, i) => Math.max(max, Math.abs(value - expected[i]!)), 0)).toBeLessThan(.000002);
  }
  expect(merged.bytes).toBeLessThan(original.bytes * .65);
});
