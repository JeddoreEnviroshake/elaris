import * as THREE from 'three';
import { expect } from 'vitest';

/** Check the GPU streams after GLTFLoader has also normalized the skin weights. */
export function checkPackedActor(scene: THREE.Group, name: string): void {
  for (const part of [name, name + '-far']) {
    const mesh = scene.getObjectByName(part) as THREE.SkinnedMesh;
    const normal = mesh.geometry.getAttribute('normal');
    const uv = mesh.geometry.getAttribute('uv');
    const weights = mesh.geometry.getAttribute('skinWeight');
    expect(normal.array).toBeInstanceOf(Int8Array);
    expect(uv.array).toBeInstanceOf(Uint16Array);
    expect(weights.array).toBeInstanceOf(Uint16Array);
    expect(normal.normalized && uv.normalized && weights.normalized).toBe(true);
    expect(normal.array.byteLength + uv.array.byteLength + weights.array.byteLength).toBe(16 * weights.count);
    let worst = 0;
    for (let i = 0; i < weights.count; i++) {
      const total = weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
      worst = Math.max(worst, Math.abs(1 - total));
    }
    expect(worst).toBeLessThan(1e-12);
  }
}
