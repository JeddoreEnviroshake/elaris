import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HarvestDebris } from '../../src/three/harvestDebris';

describe('resource feedback', () => {
  it('starts on the player-facing side of the node at contact and expires', () => {
    const debris = new HarvestDebris();
    debris.emit('tree', 10, 20, 8, 20, false, false);
    debris.update(.1, false);
    expect(debris.mesh.visible).toBe(false);
    debris.update(.04, false);
    expect(debris.mesh.count).toBe(7);
    const matrix = new THREE.Matrix4();
    debris.mesh.getMatrixAt(0, matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(matrix);
    expect(p.x).toBeCloseTo(9.78, 1);
    expect(p.z).toBeCloseTo(20, 1);
    debris.update(.85, false);
    expect(debris.mesh.count).toBe(0);
    expect(debris.mesh.visible).toBe(false);
    debris.dispose();
  });

  it('uses distinct palettes for every node and smaller bursts in Performance mode', () => {
    const debris = new HarvestDebris();
    const colors = new Set<number>();
    for (const kind of ['tree', 'plant', 'stone', 'metal', 'berry-bush'] as const) {
      debris.emit(kind, 3, 4, 3, 6, false, true);
      debris.update(.15, false);
      expect(debris.mesh.count).toBe(4);
      const color = new THREE.Color();
      debris.mesh.getColorAt(0, color);
      colors.add(color.getHex());
      debris.clear();
    }
    expect(colors.size).toBe(5);
    debris.dispose();
  });

  it('bounds simultaneous bursts and discards pending motion when reduced motion is enabled', () => {
    const debris = new HarvestDebris();
    for (let i = 0; i < 30; i++) debris.emit('metal', i, 1, i, 0, true, false);
    debris.update(.15, false);
    expect(debris.mesh.count).toBe(64);
    debris.emit('stone', 0, 0, 1, 0, false, false);
    debris.update(.01, true);
    debris.update(.15, false);
    expect(debris.mesh.count).toBe(0);
    debris.dispose();
  });
});
